/* Repositionnement manuel d'une couche : décalage exact, contrôles qui suivent, droits, motif, journal, import, calcul serveur. */
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { ouvrirApp, fermerNavigateur } = require('./harness');
after(fermerNavigateur);

const carre = (lat, lng, d) => [[lat, lng], [lat, lng + d], [lat + d, lng + d], [lat + d, lng]];

async function preparer(page) {
  return page.evaluate(async function (A) {
    window.toast = function (m) { (window.__T = window.__T || []).push(m); }; window.userPeutSurStore = function () { return true; }; window.fcDroitEcriture = function () { return true; };
    window.fcDb = async function () { return true; }; window.dbPut = async function () { return true; }; window.syncToSupabase = function () {}; window.fcEstAdmin = function () { return true; };
    window.__L = []; window.logAction = function (a, d) { window.__L.push(a + '|' + d); }; window.fonTerritoireVeille = async function () { return { changes: 0 }; }; window.fonTerritoireRender = function () {};
    APP.currentUser = { id: 'u1', nom: 'Admin' };
    var src = { source: 'Décret test', date_source: '2023-01-01' };
    DATA.couches_territoriales = [Object.assign({ id: 'cp', reference: 'C1', nom: 'Forêts', type: 'protegee', version: '1', statut: 'officiel' }, src)];
    DATA.zones_territoriales = [{ id: 'z1', couche_id: 'cp', nom: 'Réserve', categorie: 'interdit', anneaux: [A.zone], bbox: [5.3, -4.0, 5.304, -3.996] }];
    DATA.parcelles = [{ id: 'p1', ref: 'P-ETRANGERE', geo_polygon: A.parc }]; DATA.secteurs_veille = [];
    return true;
  }, { zone: carre(5.3, -4.0, 0.004), parc: carre(5.305, -3.9985, 0.0004) });   /* la parcelle est juste au nord de la zone (hors zone avant décalage, dedans après 400 m vers le nord) */
}

test('décalage exact : 468 m au nord sont bien 468 m, contours d\'origine intacts', async () => {
  const app = await ouvrirApp(); await preparer(app.page);
  const r = await app.page.evaluate(() => {
    var c = DATA.couches_territoriales[0], z = DATA.zones_territoriales[0], orig = JSON.stringify(z.anneaux);
    c.decalage = { dx: 0, dy: 468, rot: 0, ancre: fonTerCoucheCentre('cp') };
    var a = fonTerAnneaux(z)[0][0], o = z.anneaux[0][0], dN = (a[0] - o[0]) * 111132, dE = (a[1] - o[1]) * 111320 * Math.cos(o[0] * Math.PI / 180);
    return { dN: dN, dE: dE, intact: JSON.stringify(z.anneaux) === orig, bb: fonTerBboxZone(z), sans: (delete c.decalage, fonTerAnneaux(z) === z.anneaux) };
  });
  assert.ok(Math.abs(r.dN - 468) < 0.1, 'nord ' + r.dN); assert.ok(Math.abs(r.dE) < 0.1); assert.equal(r.intact, true); assert.ok(r.bb[0] > 5.3 + 0.004); assert.equal(r.sans, true);
});

test('rotation autour de l\'ancre : l\'ancre reste fixe, le coin s\'éloigne', async () => {
  const app = await ouvrirApp(); await preparer(app.page);
  const r = await app.page.evaluate(() => {
    var anc = [5.302, -3.998], d = { dx: 0, dy: 0, rot: 90, ancre: anc }, un = fonTerDecaler([anc], d)[0], coin = fonTerDecaler([[5.304, -3.998]], d)[0];
    return { fixe: Math.hypot((un[0] - anc[0]) * 111132, (un[1] - anc[1]) * 111320), coinLng: (coin[1] - anc[1]) * 111320, coinLat: (coin[0] - anc[0]) * 111132 };
  });
  assert.ok(r.fixe < 0.05); assert.ok(Math.abs(Math.abs(r.coinLng) - 222.3) < 1 && Math.abs(r.coinLat) < 1, 'rotation de 90° : le point nord passe à l\'ouest');
});

test('le contrôle des parcelles suit la couche repositionnée', async () => {
  const app = await ouvrirApp(); await preparer(app.page);
  const r = await app.page.evaluate(async () => {
    var p = DATA.parcelles[0], avant = fonTerritoireControle(p).croisements.length;
    var c = DATA.couches_territoriales[0]; c.decalage = { dx: 0, dy: 400, rot: 0, ancre: fonTerCoucheCentre('cp'), motif: 'test' }; FON_TER_BADGE.cache = {};
    var ct = fonTerritoireControle(p), apres = ct.croisements.length;
    return { avant: avant, apres: apres, niveau: ct.croisements[0] && ct.croisements[0].niveau, rapport: fonTerritoireCouchesTableHtml(ct.couches), geo: fonTerritoireGeoZones().features[0].geometry.coordinates[0][0][0][1] };
  });
  assert.equal(r.avant, 0); assert.ok(r.apres >= 1); assert.equal(r.niveau, 'critique'); assert.match(r.rapport, /repositionnée à la main/); assert.ok(r.geo > 5.3 + 0.003, 'la carte reçoit les contours décalés');
});

test('appliquer : administrateur, motif obligatoire, journal, historique ; remise à zéro rétablit l\'origine', async () => {
  const app = await ouvrirApp(); await preparer(app.page);
  const r = await app.page.evaluate(async () => {
    window.fonTerritoireDonnees = function () {}; var o = {};
    fonTerritoireRepositionOuvrir('cp'); document.getElementById('fon-rep-dy').value = '468'; fonTerritoireRepositionLire();
    await fonTerritoireRepositionAppliquer(); o.sansMotif = DATA.couches_territoriales[0].decalage || null; o.t1 = window.__T.slice(-1)[0];
    document.getElementById('fon-rep-motif').value = 'Recalage sur 2 bornes GPS'; await fonTerritoireRepositionAppliquer();
    var c = DATA.couches_territoriales[0]; o.dec = c.decalage; o.hist = c.decalage_historique.length; o.log = window.__L.filter(x => /REPOSITIONNEE/.test(x)).length; o.ferme = !document.getElementById('fon-ter-repos');
    fonTerritoireRepositionOuvrir('cp'); fonTerritoireRepositionRaz(); document.getElementById('fon-rep-motif').value = 'Retour à l\'origine'; await fonTerritoireRepositionAppliquer();
    o.apresRaz = DATA.couches_territoriales[0].decalage || null; o.hist2 = DATA.couches_territoriales[0].decalage_historique.length; return o;
  });
  assert.equal(r.sansMotif, null); assert.match(r.t1, /Motif obligatoire/); assert.equal(r.dec.dy, 468); assert.equal(r.dec.par, 'Admin'); assert.equal(r.hist, 1); assert.equal(r.log, 1); assert.equal(r.ferme, true);
  assert.equal(r.apresRaz, null); assert.equal(r.hist2, 2);
});

test('non-administrateur : refus ; calage sur 2 clics ajoute la différence', async () => {
  const app = await ouvrirApp(); await preparer(app.page);
  const r = await app.page.evaluate(() => {
    window.fcEstAdmin = function () { return false; }; fonTerritoireRepositionOuvrir('cp'); var refus = !document.getElementById('fon-ter-repos'), t = window.__T.slice(-1)[0];
    window.fcEstAdmin = function () { return true; }; window.fonTerritoireDonnees = function () {}; fonTerritoireRepositionOuvrir('cp'); fonTerritoireRepositionCaler();
    fonTerritoireCalageClic(-3.99, 5.30); fonTerritoireCalageClic(-3.99, 5.30 + 300 / 111132);   /* 300 m vers le nord */
    var d = FON_TER.decal; return { refus: refus, t: t, dy: d.dy, dx: d.dx, calage: FON_TER.calage || null, libre: fonTerCliqueLibre() };
  });
  assert.equal(r.refus, true); assert.match(r.t, /réservé à un administrateur/); assert.ok(Math.abs(r.dy - 300) < 0.5 && Math.abs(r.dx) < 0.5); assert.equal(r.calage, null);
});

test('calcul serveur refusé tant qu\'une couche est repositionnée ; un nouvel import annule le décalage', async () => {
  const app = await ouvrirApp(); await preparer(app.page);
  const r = await app.page.evaluate(async () => {
    var c = DATA.couches_territoriales[0]; c.actif = true; c.decalage = { dx: 10, dy: 0, rot: 0, ancre: [5.3, -4], motif: 'x' }; var msg = '';
    try { await fonTerritoireExactAppeler(DATA.parcelles[0]); } catch (e) { msg = e.message; }
    window.confirm = function () { return true; };
    var gj = JSON.stringify({ type: 'FeatureCollection', features: [{ type: 'Feature', properties: { nom: 'Neuve' }, geometry: { type: 'Polygon', coordinates: [[[-4.0, 5.3], [-3.99, 5.3], [-3.99, 5.31], [-4.0, 5.31], [-4.0, 5.3]]] } }] });
    await fonTerritoireImporter('cp', gj, { sansConfirmation: true, categorie: 'interdit' });
    return { msg: msg, dec: DATA.couches_territoriales[0].decalage || null, toasts: window.__T.join(' | ') };
  });
  assert.match(r.msg, /repositionnée à la main/); assert.equal(r.dec, null); assert.match(r.toasts, /décalage manuel de la couche a été annulé/);
});
