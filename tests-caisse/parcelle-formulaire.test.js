/* Parcelle — enregistrement de la fiche : les champs hors formulaire sont conservés (contour tracé, historique des bornes, système géodésique, fusion), et le contour suit les bornes. */
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { ouvrirApp, fermerNavigateur } = require('./harness');
after(fermerNavigateur);
const stub = () => {
  window.toast = function (m) { (window.__T = window.__T || []).push(m); }; window.userPeutSurStore = function () { return true; }; window.fcDroitEcriture = function () { return true; };
  window.dbPut = async function () { return true; }; window.fcDb = async function () { return true; }; window.deleteFromSupabase = function () {}; window.syncToSupabase = function () {};
  window.__LOG = []; window.logAction = async function (a, d) { window.__LOG.push(a + ' ' + d); }; window.renderParcelles = function () {}; window.updateFoncierKPIs = function () {};
  window.fonPersonneAssurer = async function () {}; window.fonTerritoireAlerteParcelle = function () {}; window.comptabiliserAcquisitionParcelle = async function () { return {}; };
  window.hasRole = function () { return true; }; DATA.couches_territoriales = []; DATA.zones_territoriales = [];
};
const BORNES = [{ nom: 'B1', x: 427140.456, y: 577893.618 }, { nom: 'B2', x: 427240.456, y: 577893.618 }, { nom: 'B3', x: 427240.456, y: 577993.618 }, { nom: 'B4', x: 427140.456, y: 577993.618 }];
test('enregistrer la fiche conserve les champs hors formulaire (contour, historique, système, fusion, journal) ; les champs du formulaire sont bien pris en compte', async () => {
  const app = await ouvrirApp();
  const r = await app.page.evaluate(async ({ st, B }) => {
    new Function('(' + st + ')()')(); var o = {};
    DATA.parcelles = [{ id: 'p1', ref: 'P-001', regime: 'urbain', superficie: 10000, statut: 'prospection', utm_zone: 30, bornes: JSON.parse(JSON.stringify(B)), geo_polygon: [[5.2, -4], [5.2, -3.99], [5.21, -3.99]], systeme_geodesique: 'UTM30N-Abidjan87 (Clarke 1880) (relevé importé)', datum: 'abidjan87',
      historique_bornes: [{ le: '2026-11-01', nb: 4 }], historique: [{ action: 'Relevé de bornes importé' }], fusionnee_dans: 'p9', derogation_chevauchement: { motif: 'Accord', avec: ['p2'] }, _modifie: '2026-11-01T00:00:00.000Z', created_at: '2026-10-01', localisation: 'Ancienne' }];
    openParcelle('p1'); document.getElementById('parc-localisation').value = 'Nouvelle localisation';
    await saveParcelle(); var p = DATA.parcelles[0];
    o.form = [p.localisation, p.ref, p.created_at]; o.garde = [p.geo_polygon && p.geo_polygon.length, p.systeme_geodesique, p.datum, (p.historique_bornes || []).length, (p.historique || []).length, p.fusionnee_dans, p.derogation_chevauchement && p.derogation_chevauchement.motif];
    o.meta = p._modifie; o.compte = DATA.parcelles.length; o.toast = (window.__T || []).slice(-1)[0];
    return o;
  }, { st: stub.toString(), B: BORNES });
  assert.deepEqual(r.form, ['Nouvelle localisation', 'P-001', '2026-10-01']); assert.deepEqual(r.garde, [3, 'UTM30N-Abidjan87 (Clarke 1880) (relevé importé)', 'abidjan87', 1, 1, 'p9', 'Accord']); assert.equal(r.compte, 1); assert.match(r.toast, /enregistrée/);
  assert.notEqual(r.meta, '2026-11-01T00:00:00.000Z', 'les champs de synchronisation ne sont pas repris tels quels');
});
test('le contour tracé est recalculé depuis les bornes si le système change ; conservé sans bornes', async () => {
  const app = await ouvrirApp();
  const r = await app.page.evaluate(async ({ st, B }) => {
    new Function('(' + st + ')()')(); var o = {};
    DATA.parcelles = [{ id: 'p1', ref: 'P-001', regime: 'urbain', superficie: 10000, utm_zone: 30, bornes: JSON.parse(JSON.stringify(B)), geo_polygon: [[1, 1], [1, 2], [2, 2]], datum: '' }, { id: 'p2', ref: 'P-002', regime: 'urbain', superficie: 100, geo_polygon: [[5.2, -4], [5.2, -3.99], [5.21, -3.99]] }];
    openParcelle('p1'); await saveParcelle(); o.memeSysteme = DATA.parcelles[0].geo_polygon ? DATA.parcelles[0].geo_polygon.length : 0;
    openParcelle('p1'); document.getElementById('parc-datum').value = 'abidjan87'; await saveParcelle(); var p = DATA.parcelles[0]; o.change = [p.geo_polygon === undefined, p.datum, _sigParcellePath(p)[0][0] > 5.23];
    openParcelle('p2'); await saveParcelle(); o.sansBornes = DATA.parcelles[1].geo_polygon ? DATA.parcelles[1].geo_polygon.length : 0;
    return o;
  }, { st: stub.toString(), B: BORNES });
  assert.equal(r.memeSysteme, 3); assert.deepEqual(r.change, [true, 'abidjan87', true]); assert.equal(r.sansBornes, 3);
});
