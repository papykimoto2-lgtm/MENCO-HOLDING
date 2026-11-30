/* Foncier — SDUGA 2014 inclus : lecture du fichier, chargement des couches et plans par les écritures normales, idempotence, droits, annulation. */
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), path = require('path');
const { ouvrirApp, fermerNavigateur } = require('./harness');
after(fermerNavigateur);
const FICHIER = path.join(__dirname, '..', 'donnees', 'sduga-2014.json');
const stub = () => {
  window.toast = function (m) { (window.__T = window.__T || []).push(m); }; window.userPeutSurStore = function () { return true; }; window.fcDroitEcriture = function () { return true; }; window.fcEstAdmin = function () { return true; };
  window.fcDb = async function () { return true; }; window.dbPut = async function () { return true; }; window.dbDelete = async function () { return true; }; window.syncToSupabase = function () {}; window.deleteFromSupabase = function () {};
  window.__LOG = []; window.logAction = async function (a, d) { window.__LOG.push(a + ' ' + d); };
  DATA.couches_territoriales = []; DATA.zones_territoriales = []; DATA.plans_fonciers = []; DATA.audits_fonciers = []; DATA.secteurs_veille = []; DATA.parcelles = [];
};
test('fichier : structure, provenance, catégories, comptes, aucun hors pays, polygones fermés', async () => {
  const d = JSON.parse(fs.readFileSync(FICHIER, 'utf8'));
  assert.ok(d.meta.source && d.meta.date_source && d.meta.version && d.meta.statut === 'indicatif'); assert.match(d.meta.crs, /470 m/);
  assert.deepEqual(d.couches.map((c) => c.cle + ':' + c.type + ':' + c.categorie), ['zonage:sduga:info', 'zad:zad:sous_condition', 'protegees:protegee:interdit', 'eau:hydrologie:sous_condition', 'equipements:sduga:info', 'infra:infrastructure:alerte']);
  assert.equal(d.couches.reduce((s, c) => s + c.geojson.features.length, 0), 794); assert.deepEqual(d.plans.map((p) => p.cle), ['voirie', 'masse']);
  let hors = 0, ouverts = 0; d.couches.forEach((c) => c.geojson.features.forEach((f) => { assert.equal(f.properties.categorie, c.categorie); assert.ok(f.properties.nom && f.properties.couche_dxf); f.geometry.coordinates.forEach((r) => { const a = r[0], b = r[r.length - 1]; if (a[0] !== b[0] || a[1] !== b[1]) ouverts++; r.forEach((q) => { if (q[0] < -8.7 || q[0] > -2.4 || q[1] < 4.2 || q[1] > 10.8) hors++; }); }); }));
  assert.equal(hors, 0); assert.equal(ouverts, 0);
});
test('chargement : 6 couches, 794 zones, 2 plans, provenance, journal ; relance sans effet ; annulation ; fichier absent ; sans droit', async () => {
  const app = await ouvrirApp(); const txt = fs.readFileSync(FICHIER, 'utf8');
  const r = await app.page.evaluate(async ({ st, txt }) => {
    new Function('(' + st + ')()')(); var o = {}; window.fetch = async function (u) { return { ok: true, status: 200, json: async function () { return JSON.parse(txt); } }; };
    window.confirm = function () { return false; }; o.annule = await fonSdugaCharger(); o.apresAnnul = [DATA.couches_territoriales.length, DATA.zones_territoriales.length];
    var msg = ''; window.confirm = function (m) { msg = m; return true; }; o.ok = await fonSdugaCharger(); o.msg = [/794 zone/.test(msg), /indicatif/.test(msg), /470 m/.test(msg), /valider par la direction/.test(msg)];
    var C = DATA.couches_territoriales; o.couches = C.map(function (c) { return c.type + ':' + c.statut + ':' + c.actif + ':' + c.import_nb; }).join('|'); o.refs = /^COU-\d{4}-001$/.test(C[0].reference) && /^COU-\d{4}-006$/.test(C[5].reference);
    o.prov = C.every(function (c) { return fonTerritoireProvenanceComplete(c) && /^sduga-2014:/.test(c.origine_donnees); }); o.zones = DATA.zones_territoriales.length;
    var cat = {}; DATA.zones_territoriales.forEach(function (z) { cat[z.categorie] = (cat[z.categorie] || 0) + 1; }); o.cat = cat; o.actives = fonTerritoireCouchesActives().length;
    o.plans = DATA.plans_fonciers.map(function (p) { return p.type + ':' + p.actif + ':' + p.nbPoly + '/' + p.nbLignes; }); o.refsP = DATA.plans_fonciers.map(function (p) { return p.reference; }).join(',').replace(/\d{4}/g, 'AAAA');
    o.log = window.__LOG.filter(function (l) { return /FONCIER_SDUGA_CHARGEMENT/.test(l); }).length;
    window.confirm = function () { return true; }; var avant = [C.length, DATA.zones_territoriales.length, DATA.plans_fonciers.length]; o.relance = await fonSdugaCharger(); o.idem = avant.join() === [DATA.couches_territoriales.length, DATA.zones_territoriales.length, DATA.plans_fonciers.length].join(); o.msgRelance = (window.__T || []).slice(-1)[0];
    DATA.couches_territoriales = []; DATA.zones_territoriales = []; DATA.plans_fonciers = []; window.fetch = async function () { return { ok: false, status: 404, json: async function () { return {}; } }; }; o.absent = await fonSdugaCharger(); o.msgAbsent = (window.__T || []).slice(-1)[0];
    window.fetch = async function () { return { ok: true, status: 200, json: async function () { return JSON.parse(txt); } }; }; window.fcDroitEcriture = function () { return false; }; o.sansDroit = await fonSdugaCharger(); o.vide = DATA.couches_territoriales.length;
    return o;
  }, { st: stub.toString(), txt });
  assert.equal(r.annule, false); assert.deepEqual(r.apresAnnul, [0, 0]); assert.equal(r.ok, true); assert.deepEqual(r.msg, [true, true, true, true]);
  assert.match(r.couches, /^sduga:indicatif:true:344\|zad:indicatif:true:31\|protegee:indicatif:true:125\|hydrologie:indicatif:true:32\|sduga:indicatif:true:254\|infrastructure:indicatif:true:8$/);
  assert.ok(r.refs && r.prov); assert.equal(r.zones, 794); assert.deepEqual(r.cat, { info: 598, sous_condition: 63, interdit: 125, alerte: 8 }); assert.equal(r.actives, 6);
  assert.equal(r.plans.length, 2); assert.match(r.plans[0], /^dxf:true:\d+\/\d+$/); assert.equal(r.refsP, 'PLN-AAAA-001,PLN-AAAA-002'); assert.equal(r.log, 1);
  assert.equal(r.relance, false); assert.ok(r.idem); assert.match(r.msgRelance, /déjà chargé/); assert.equal(r.absent, false); assert.match(r.msgAbsent, /introuvable/); assert.equal(r.sansDroit, false); assert.equal(r.vide, 0);
});
test('contrôle réel : une parcelle dans une aire protégée du SDUGA remonte en critique ; hors zones = aucun croisement', async () => {
  const app = await ouvrirApp(); const txt = fs.readFileSync(FICHIER, 'utf8');
  const r = await app.page.evaluate(async ({ st, txt }) => {
    new Function('(' + st + ')()')(); var o = {}; window.fetch = async function () { return { ok: true, status: 200, json: async function () { return JSON.parse(txt); } }; }; window.confirm = function () { return true; };
    await fonSdugaCharger(); var z = DATA.zones_territoriales.filter(function (x) { return x.categorie === 'interdit'; }).sort(function (a, b) { return (b.anneaux[0].length) - (a.anneaux[0].length); })[0];
    var ring = z.anneaux[0], la = 0, lo = 0; ring.forEach(function (q) { la += q[0]; lo += q[1]; }); la /= ring.length; lo /= ring.length; var d = 0.00015;
    DATA.parcelles = [{ id: 'p1', ref: 'P-DANS', geo_polygon: [[la, lo], [la, lo + d], [la + d, lo + d], [la + d, lo]] }, { id: 'p2', ref: 'P-LOIN', geo_polygon: [[10.0, -5.0], [10.0, -4.9998], [10.0002, -4.9998], [10.0002, -5.0]] }];
    var c1 = fonTerritoireControle(DATA.parcelles[0]); var c2 = fonTerritoireControle(DATA.parcelles[1]);
    o.c1 = [c1.contour, c1.croisements.length > 0, c1.croisements.length ? c1.croisements[0].niveau : '']; o.c2 = [c2.contour, c2.croisements.length]; return o;
  }, { st: stub.toString(), txt });
  assert.equal(r.c1[0], true); assert.ok(r.c1[1], 'croisement attendu'); assert.deepEqual(r.c2, [true, 0]);
});
test('contrôle d\'envoi : « enregistré » n\'est pas « en base » — base non configurée, hors session, en attente, quarantaine, envoyé', async () => {
  const app = await ouvrirApp();
  const r = await app.page.evaluate(async () => {
    var o = {}; window.__T = []; window.toast = function (m) { window.__T.push(m); }; window.__LOG = []; window.logAction = async function (a, d) { window.__LOG.push(a + ' ' + d); };
    window.flushDirtySync = async function () {}; window.flushSyncOutbox = async function () {}; var fil = [], quar = []; window._outboxRead = function () { return fil; }; window._quarRead = function () { return quar; };
    var sb = { url: SB.url, key: SB.key }; var etat = function (v) { return v.cause; };
    SB.url = ''; SB.key = ''; o.sansBase = etat(await fonSdugaVerifierEnvoi(1, 2, 1));
    SB.url = 'https://x.supabase.co'; SB.key = 'k'; window.staffActif = function () { return false; }; o.sansSession = etat(await fonSdugaVerifierEnvoi(1, 2, 1));
    window.staffActif = function () { return true; }; fil.push({ table: 'pi_zones_territoriales', id: 'z1' }); window._lastSupaError = 'HTTP 404 : relation does not exist'; o.attente = etat(await fonSdugaVerifierEnvoi(1, 2, 1));
    fil.length = 0; quar.push({ table: 'pi_couches_territoriales', id: 'c1', quarantaine_le: new Date().toISOString(), raison: 'HTTP 422 : contrainte' }); o.quar = etat(await fonSdugaVerifierEnvoi(1, 2, 1));
    quar.length = 0; var v = await fonSdugaVerifierEnvoi(1, 2, 1); o.ok = [v.ok, v.cause]; o.autreTable = (fil.push({ table: 'pi_clients', id: 'x' }), (await fonSdugaVerifierEnvoi(1, 2, 1)).ok);
    o.log = window.__LOG.filter(function (l) { return /^FONCIER_SDUGA_ENVOI/.test(l); }).length; o.dernier = window.__T.slice(-1)[0]; SB.url = sb.url; SB.key = sb.key; return o;
  });
  assert.match(r.sansBase, /pas configurée/); assert.match(r.sansSession, /session du personnel/); assert.match(r.attente, /1 enregistrement\(s\) en attente.*404.*foncier_territoire_l18\.sql/);
  assert.match(r.quar, /refusé\(s\) par la base.*422/); assert.deepEqual(r.ok, [true, '']); assert.equal(r.autreTable, true); assert.equal(r.log, 6); assert.match(r.dernier, /envoyé à la base/);
});
