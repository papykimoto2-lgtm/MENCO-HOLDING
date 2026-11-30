/* Foncier — schéma directeur de Yamoussoukro / Attiégouakro (2023) inclus : fichier, chargement par le même circuit que le SDUGA, journal, idempotence, contrôle réel. */
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), path = require('path');
const { ouvrirApp, fermerNavigateur } = require('./harness');
after(fermerNavigateur);
const FICHIER = path.join(__dirname, '..', 'donnees', 'schema-directeur-yamoussoukro-2023.json');
const stub = () => {
  window.toast = function (m) { (window.__T = window.__T || []).push(m); }; window.userPeutSurStore = function () { return true; }; window.fcDroitEcriture = function () { return true; }; window.fcEstAdmin = function () { return true; };
  window.fcDb = async function () { return true; }; window.dbPut = async function () { return true; }; window.dbDelete = async function () { return true; }; window.syncToSupabase = function () {}; window.deleteFromSupabase = function () {};
  window.__LOG = []; window.logAction = async function (a, d) { window.__LOG.push(a + ' ' + d); };
  DATA.couches_territoriales = []; DATA.zones_territoriales = []; DATA.plans_fonciers = []; DATA.audits_fonciers = []; DATA.secteurs_veille = []; DATA.parcelles = [];
};
test('fichier : provenance, datum signalé non déclaré, 7 couches, limites de l\'ERP respectées, contours fermés, emprise de Yamoussoukro', () => {
  const d = JSON.parse(fs.readFileSync(FICHIER, 'utf8'));
  assert.ok(d.meta.source && d.meta.date_source && d.meta.version && d.meta.statut === 'indicatif'); assert.match(d.meta.crs, /NON DÉCLARÉ/); assert.match(d.meta.crs, /Abidjan 1987/); assert.match(d.meta.crs, /470 m/);
  assert.deepEqual(d.couches.map((c) => c.cle + ':' + c.type + ':' + c.categorie), ['habitat_etendu:sduga:info', 'habitat_existant:sduga:info', 'reserves:sduga:alerte', 'equipements_existants:sduga:info', 'equipements_prevus:sduga:alerte', 'espaces_verts:sduga:sous_condition', 'bas_fonds:hydrologie:sous_condition']);
  let hors = 0, ouverts = 0, trop = 0, vides = 0;
  d.couches.forEach((c) => { assert.ok(c.geojson.features.length >= 1 && c.geojson.features.length <= 1500, c.cle + ' : ' + c.geojson.features.length + ' zones'); c.geojson.features.forEach((f) => { assert.equal(f.properties.categorie, c.categorie); assert.ok(f.properties.nom && f.properties.couche_dxf); assert.equal(f.geometry.type, 'Polygon'); assert.equal(f.geometry.coordinates.length, 1, 'un seul anneau (trous ignorés)'); const r = f.geometry.coordinates[0]; if (r[0][0] !== r[r.length - 1][0] || r[0][1] !== r[r.length - 1][1]) ouverts++; if (r.length - 1 > 800) trop++; if (r.length < 4) vides++; r.forEach((q) => { if (q[0] < -5.7 || q[0] > -4.9 || q[1] < 6.5 || q[1] > 7.2) hors++; }); }); });
  assert.equal(hors, 0); assert.equal(ouverts, 0); assert.equal(trop, 0); assert.equal(vides, 0);
  assert.deepEqual(d.plans.map((p) => p.cle), ['voirie', 'lots']); d.plans.forEach((p) => { assert.ok(p.geo.features.length > 100); p.geo.features.forEach((f) => assert.ok(f.geometry.type === 'Polygon' || f.geometry.type === 'LineString')); });
});
test('chargement : 7 couches, plans, provenance, journal propre, idempotence, annulation, indépendant du SDUGA', async () => {
  const app = await ouvrirApp(); const txt = fs.readFileSync(FICHIER, 'utf8'), D = JSON.parse(txt), nz = D.couches.reduce((s, c) => s + c.geojson.features.length, 0);
  const r = await app.page.evaluate(async ({ st, txt }) => {
    new Function('(' + st + ')()')(); var o = {}; window.fetch = async function () { return { ok: true, status: 200, json: async function () { return JSON.parse(txt); } }; };
    window.confirm = function () { return false; }; o.annule = await fonSdugaCharger('sdy-2023'); o.apresAnnul = [DATA.couches_territoriales.length, DATA.zones_territoriales.length];
    var msg = ''; window.confirm = function (m) { msg = m; return true; }; o.ok = await fonSdugaCharger('sdy-2023'); o.msg = [/Charger le schéma directeur de Yamoussoukro/.test(msg), /indicatif/.test(msg), /NON DÉCLARÉ/.test(msg), /valider par la direction/.test(msg)];
    var C = DATA.couches_territoriales; o.couches = C.length; o.origines = C.every(function (c) { return /^sdy-2023:/.test(c.origine_donnees) && c.statut === 'indicatif' && c.perimetre === 'Yamoussoukro — Attiégouakro' && fonTerritoireProvenanceComplete(c); }); o.zones = DATA.zones_territoriales.length; o.plans = DATA.plans_fonciers.map(function (p) { return p.origine_donnees; }).join(',');
    o.refsDistinctes = new Set(C.map(function (c) { return c.reference; })).size === C.length; o.log = window.__LOG.filter(function (l) { return /^FONCIER_SDY_CHARGEMENT/.test(l); }).length; o.logSduga = window.__LOG.filter(function (l) { return /^FONCIER_SDUGA/.test(l); }).length;
    window.__T = []; o.relance = await fonSdugaCharger('sdy-2023'); o.msgRelance = (window.__T || []).slice(-1)[0];
    var avant = DATA.couches_territoriales.length; window.confirm = function () { return false; }; o.sdugaIntact = [await fonSdugaCharger(), DATA.couches_territoriales.length === avant];
    return o;
  }, { st: stub.toString(), txt });
  assert.equal(r.annule, false); assert.deepEqual(r.apresAnnul, [0, 0]); assert.equal(r.ok, true); assert.deepEqual(r.msg, [true, true, true, true]); assert.equal(r.couches, 7); assert.equal(r.origines, true); assert.equal(r.zones, nz); assert.equal(r.plans, 'sdy-2023:voirie,sdy-2023:lots');
  assert.equal(r.refsDistinctes, true); assert.equal(r.log, 1); assert.equal(r.logSduga, 0); assert.equal(r.relance, false); assert.match(r.msgRelance, /déjà chargé/); assert.deepEqual(r.sdugaIntact, [false, true]);
});
test('contrôle réel : une parcelle dans une réserve foncière pour équipements remonte en alerte ; hors zones = aucun croisement', async () => {
  const app = await ouvrirApp(); const txt = fs.readFileSync(FICHIER, 'utf8');
  const r = await app.page.evaluate(async ({ st, txt }) => {
    new Function('(' + st + ')()')(); var o = {}; window.fetch = async function () { return { ok: true, status: 200, json: async function () { return JSON.parse(txt); } }; }; window.confirm = function () { return true; };
    await fonSdugaCharger('sdy-2023'); var res = DATA.couches_territoriales.find(function (c) { return /réserves foncières/.test(c.nom); }); var Z = DATA.zones_territoriales.filter(function (z) { return z.couche_id === res.id; }).sort(function (a, b) { return b.anneaux[0].length - a.anneaux[0].length; })[0];
    var ring = Z.anneaux[0], la = 0, lo = 0; ring.forEach(function (q) { la += q[0]; lo += q[1]; }); la /= ring.length; lo /= ring.length; var d = 0.00004;
    DATA.parcelles = [{ id: 'p1', ref: 'P-DANS', geo_polygon: [[la, lo], [la, lo + d], [la + d, lo + d], [la + d, lo]] }, { id: 'p2', ref: 'P-LOIN', geo_polygon: [[10.0, -5.0], [10.0, -4.9998], [10.0002, -4.9998], [10.0002, -5.0]] }];
    var c1 = fonTerritoireControle(DATA.parcelles[0]), c2 = fonTerritoireControle(DATA.parcelles[1]); o.c1 = [c1.contour, c1.croisements.length > 0]; o.c2 = [c2.contour, c2.croisements.length]; o.couche = res.nom; return o;
  }, { st: stub.toString(), txt });
  assert.equal(r.c1[0], true); assert.ok(r.c1[1], 'croisement attendu dans ' + r.couche); assert.deepEqual(r.c2, [true, 0]);
});
