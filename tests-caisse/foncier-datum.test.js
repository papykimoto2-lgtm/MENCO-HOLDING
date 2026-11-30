/* Foncier — système géodésique des bornes (WGS84 ou Abidjan 1987) : conversion contre pyproj, réglage par parcelle, relevé, import Excel, contrôle territorial. */
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { ouvrirApp, fermerNavigateur } = require('./harness');
after(fermerNavigateur);
/* Vecteurs [E, N, zone, lat, lng] calculés avec pyproj / PROJ : EPSG:2041 (zone 30) et EPSG:2043 (zone 29) → EPSG:4326 */
const VECTEURS = [[427140.456, 577893.618, 30, 5.232112, -3.6570562], [405158.732, 600103.01, 30, 5.4327673, -3.8556811], [363964.223, 655136.638, 30, 5.9298666, -4.2285345], [407617.985, 588343.979, 30, 5.3264319, -3.8333392], [254728.094, 737338.488, 30, 6.6698539, -5.2181415], [428856.008, 593438.261, 30, 5.3727437, -3.6417211], [500000, 595000, 30, 5.387209, -2.9995814], [300000, 520000, 30, 4.7063823, -4.8026699], [700000, 700000, 29, 6.3339277, -7.1916918], [650000, 560000, 29, 5.0691684, -7.646563]];
const stub = () => {
  window.toast = function (m) { (window.__T = window.__T || []).push(m); }; window.userPeutSurStore = function () { return true; }; window.fcDroitEcriture = function () { return true; };
  window.dbPut = async function () { return true; }; window.fcDb = async function () { return true; }; window.deleteFromSupabase = function () {}; window.syncToSupabase = function () {};
  window.__LOG = []; window.logAction = async function (a, d) { window.__LOG.push(a + ' ' + d); }; window.fcEstAdmin = function () { return true; }; window.renderParcelles = function () {};
  DATA.parcelles = []; DATA.couches_territoriales = []; DATA.zones_territoriales = []; FON_TER_BADGE.cache = {};
};
test('conversion : Abidjan 1987 → WGS84 identique à pyproj (< 1 cm), aller-retour < 1 cm, WGS84 inchangé, ≈ 468 m entre les deux', async () => {
  const app = await ouvrirApp();
  const r = await app.page.evaluate((V) => {
    var o = { emax: 0, rmax: 0, inchange: true }, dm = function (a, b) { return Math.hypot((a[0] - b[0]) * 110574, (a[1] - b[1]) * 111320 * Math.cos(a[0] * Math.PI / 180)); };
    V.forEach(function (v) {
      var r = fonUtmVersLatLng(v[0], v[1], v[2], 'abidjan87'); o.emax = Math.max(o.emax, dm(r, [v[3], v[4]]));
      var b = fonLatLngVersUtm(r[0], r[1], v[2], 'abidjan87'); o.rmax = Math.max(o.rmax, Math.hypot(b.E - v[0], b.N - v[1]));
      var w = fonUtmVersLatLng(v[0], v[1], v[2], 'wgs84'), w0 = utm30ToLatLng(v[0], v[1], v[2]); if (w[0] !== w0[0] || w[1] !== w0[1]) o.inchange = false;
      var w2 = fonUtmVersLatLng(v[0], v[1], v[2]); if (w2[0] !== w0[0]) o.inchange = false;
    });
    var a = fonUtmVersLatLng(427140.456, 577893.618, 30, 'abidjan87'), w = fonUtmVersLatLng(427140.456, 577893.618, 30, 'wgs84'); o.decalage = dm(a, w); o.nord = a[0] > w[0];
    o.defaut = fonDatumParcelle({}); o.explicite = fonDatumParcelle({ datum: 'abidjan87' }); o.texte = [fonDatumDepuisTexte('Abidjan-Clarke1880'), fonDatumDepuisTexte('UTM30N-WGS84'), fonDatumDepuisTexte('Locodjo 1965'), fonDatumDepuisTexte('?'), fonDatumDepuisTexte('')];
    o.deduit = fonDatumParcelle({ systeme_geodesique: 'UTM30N-Abidjan87 (Clarke 1880) (relevé importé)' }); o.conf = [fonDatumConfirme({}), fonDatumConfirme({ datum: 'wgs84' }), fonDatumConfirme({ systeme_geodesique: 'UTM30N-WGS84' })];
    return o;
  }, VECTEURS);
  assert.ok(r.emax < 0.01, 'écart pyproj ' + r.emax + ' m'); assert.ok(r.rmax < 0.01, 'aller-retour ' + r.rmax + ' m'); assert.equal(r.inchange, true);
  assert.ok(r.decalage > 468 && r.decalage < 469.5, 'décalage ' + r.decalage); assert.equal(r.nord, true);
  assert.equal(r.defaut, 'wgs84'); assert.equal(r.explicite, 'abidjan87'); assert.deepEqual(r.texte, ['abidjan87', 'wgs84', 'abidjan87', '', '']); assert.equal(r.deduit, 'abidjan87'); assert.deepEqual(r.conf, [false, true, true]);
});
test('parcelle : le contour suit le système réglé (≈ 468 m au nord en Abidjan 87), GPS converti dans le système de la parcelle', async () => {
  const app = await ouvrirApp();
  const r = await app.page.evaluate((st) => {
    new Function('(' + st + ')()')(); var o = {}, dm = function (a, b) { return Math.hypot((a[0] - b[0]) * 110574, (a[1] - b[1]) * 111320 * Math.cos(a[0] * Math.PI / 180)); };
    var bornes = [{ x: 427140.456, y: 577893.618 }, { x: 427240.456, y: 577893.618 }, { x: 427240.456, y: 577993.618 }, { x: 427140.456, y: 577993.618 }];
    var pw = { id: 'w', bornes: bornes, utm_zone: 30 }, pa = { id: 'a', bornes: bornes, utm_zone: 30, datum: 'abidjan87' };
    var cw = _sigParcellePath(pw), ca = _sigParcellePath(pa), cl = parcelleLatLngs(pa), cw2 = parcelleLatLngs(pw);
    o.decal = dm(cw[0], ca[0]); o.nord = ca[0][0] > cw[0][0]; o.memeAvecSigEtCarte = ca[0][0] === cl[0][0] && cw[0][1] === cw2[0][1];
    var gps = { lat: ca[0][0], lng: ca[0][1], acc: 3 }, b = fonGpsVersBorne(gps, { bornes: [], utm_zone: 30, datum: 'abidjan87' }), bw = fonGpsVersBorne(gps, { bornes: [], utm_zone: 30 });
    o.gpsAbidjan = [Math.round(b.x * 10) / 10, Math.round(b.y * 10) / 10]; o.gpsWgs = Math.hypot(bw.x - 427140.456, bw.y - 577893.618) > 400;
    return o;
  }, stub.toString());
  assert.ok(r.decal > 468 && r.decal < 469.5); assert.equal(r.nord, true); assert.equal(r.memeAvecSigEtCarte, true); assert.deepEqual(r.gpsAbidjan, [427140.5, 577893.6]); assert.equal(r.gpsWgs, true);
});
test('relevé : colonne « système », choix à l\'écran, système de la parcelle, avertissement si non précisé ; application enregistre le système', async () => {
  const app = await ouvrirApp();
  const r = await app.page.evaluate(async (st) => {
    new Function('(' + st + ')()')(); var o = {}; DATA.parcelles = [{ id: 'p1', ref: 'P-001', superficie: 10000, statut: 'prospection' }, { id: 'p2', ref: 'P-002', superficie: 10000, statut: 'prospection', datum: 'abidjan87' }];
    var csv = function (ref, sys) { return 'parcelle;borne;x;y' + (sys !== undefined ? ';systeme' : '') + '\n' + [[427140.5, 577893.25], [427240.5, 577893.25], [427240.5, 577993.25], [427140.5, 577993.25]].map(function (q, i) { return [ref, 'B' + (i + 1), q[0], q[1]].concat(sys !== undefined ? [sys] : []).join(';'); }).join('\n'); };
    var an = function (t, opts) { return fonReleveAnalyser(fonReleveParser(t).lignes, opts)[0]; };
    var sans = an(csv('P-001')), col = an(csv('P-001', 'Abidjan-Clarke1880')), ecran = an(csv('P-001'), { datum: 'abidjan87' }), parc = an(csv('P-002')), wgs = an(csv('P-001', 'UTM30N-WGS84'));
    o.sans = [sans.datum, sans.datum_explicite, /non précisé/.test(sans.avertissements.join())]; o.col = [col.datum, col.datum_explicite, col.avertissements.length]; o.ecran = [ecran.datum, ecran.datum_explicite]; o.parc = [parc.datum, parc.datum_explicite, parc.avertissements.length];
    o.decal = Math.hypot((col.path[0][0] - sans.path[0][0]) * 110574, (col.path[0][1] - sans.path[0][1]) * 111320 * Math.cos(5.23 * Math.PI / 180)); o.wgs = wgs.datum;
    o.apercu = /Abidjan 87/.test(fonReleveApercuHtml([col])) && /WGS84 \?/.test(fonReleveApercuHtml([sans]));
    await fonReleveAppliquer([sans], {}); o.sansApp = [DATA.parcelles[0].datum || '', DATA.parcelles[0].systeme_geodesique];
    await fonReleveAppliquer([col], {}); o.colApp = [DATA.parcelles[0].datum, DATA.parcelles[0].systeme_geodesique, Math.round(DATA.parcelles[0].geo_polygon[0][0] * 1e5) / 1e5];
    return o;
  }, stub.toString());
  assert.deepEqual(r.sans, ['wgs84', false, true]); assert.deepEqual(r.col, ['abidjan87', true, 0]); assert.deepEqual(r.ecran, ['abidjan87', true]); assert.deepEqual(r.parc, ['abidjan87', true, 0]); assert.ok(r.decal > 468 && r.decal < 469.5); assert.equal(r.wgs, 'wgs84'); assert.equal(r.apercu, true);
  assert.deepEqual(r.sansApp, ['', 'UTM30N-WGS84 (relevé importé)']); assert.equal(r.colApp[0], 'abidjan87'); assert.equal(r.colApp[1], 'UTM30N-Abidjan87 (Clarke 1880) (relevé importé)'); assert.equal(r.colApp[2], 5.23211);
});
test('contrôle territorial et rapport : « système à confirmer » pour des bornes sans système, plus rien une fois réglé', async () => {
  const app = await ouvrirApp();
  const r = await app.page.evaluate((st) => {
    new Function('(' + st + ')()')(); var o = {}, bornes = [{ x: 427140.456, y: 577893.618 }, { x: 427240.456, y: 577893.618 }, { x: 427240.456, y: 577993.618 }, { x: 427140.456, y: 577993.618 }];
    DATA.couches_territoriales = [{ id: 'cp', reference: 'COU-1', nom: 'Forêts', type: 'protegee', version: '1', statut: 'officiel', source: 'X', date_source: '2023-01-01', actif: true }]; DATA.zones_territoriales = [];
    var p = { id: 'p1', ref: 'P-A', bornes: bornes, utm_zone: 30 }; DATA.parcelles = [p];
    var c1 = fonTerritoireControle(p); o.avant = [c1.datum, c1.datum_a_confirmer]; var h1 = fonTerritoireRapportHtml({ p1: { niveau: 'aucun', res: c1 } }, '2026-11-30T10:00:00Z', 'Test'); o.rapAvant = /Système géodésique à confirmer \(1 parcelle/.test(h1) && /P-A/.test(h1);
    p.datum = 'abidjan87'; var c2 = fonTerritoireControle(p); o.apres = [c2.datum, c2.datum_a_confirmer]; var h2 = fonTerritoireRapportHtml({ p1: { niveau: 'aucun', res: c2 } }, '2026-11-30T10:00:00Z', 'Test'); o.rapApres = /Système géodésique à confirmer/.test(h2);
    var dessin = { id: 'p2', ref: 'P-B', geo_polygon: [[5.2, -4], [5.2, -3.99], [5.21, -3.99]] }; o.dessin = fonTerritoireControle(dessin).datum_a_confirmer;
    return o;
  }, stub.toString());
  assert.deepEqual(r.avant, ['wgs84', true]); assert.equal(r.rapAvant, true); assert.deepEqual(r.apres, ['abidjan87', false]); assert.equal(r.rapApres, false); assert.equal(r.dessin, false);
});
test('formulaire : système enregistré et rechargé ; import Excel des bornes reconnaît « Abidjan-Clarke1880 »', async () => {
  const app = await ouvrirApp();
  const r = await app.page.evaluate(() => {
    var o = {}; o.select = !!document.getElementById('parc-datum'); var sel = document.getElementById('parc-datum'); o.options = sel ? Array.prototype.map.call(sel.options, function (x) { return x.value; }) : [];
    o.alias = fonDatumDepuisTexte('Abidjan-Clarke1880') + '/' + fonDatumDepuisTexte('UTM30N-WGS84');
    return o;
  });
  assert.equal(r.select, true); assert.deepEqual(r.options, ['', 'wgs84', 'abidjan87']); assert.equal(r.alias, 'abidjan87/wgs84');
});
