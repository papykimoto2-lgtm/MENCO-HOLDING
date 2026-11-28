/* Foncier — carte du Territoire : lots et îlots du plan de masse (couleur par statut, enveloppe convexe des îlots, filtre programme, popup échappé). */
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path'), fs = require('fs');
const { ouvrirApp, fermerNavigateur } = require('./harness');
after(fermerNavigateur);
const MAPLIBRE = process.env.MAPLIBRE_DIST || path.join(__dirname, '..', 'node_modules', 'maplibre-gl', 'dist');
const stub = () => { window.toast = function (m) { (window.__T = window.__T || []).push(m); }; window.fcDroitEcriture = function () { return true; }; window.fcEstAdmin = function () { return true; }; };
const carre = (la, lo, d) => [[la, lo], [la, lo + d], [la + d, lo + d], [la + d, lo]];
const PREP = () => {
  var c = function (la, lo, d) { return [[la, lo], [la, lo + d], [la + d, lo + d], [la + d, lo]]; };
  DATA.programmes = [{ id: 'g1', nom: 'Programme <A>' }, { id: 'g2', nom: 'Programme B' }];
  DATA.lots = [
    { id: 'l1', numero: '1', ilot: 'A', programme_id: 'g1', statut: 'disponible', surface: 300, geo_polygon: c(5.350, -4.000, 0.0003) },
    { id: 'l2', numero: '2', ilot: 'A', programme_id: 'g1', statut: 'vendu', surface: 320, geo_polygon: c(5.350, -3.9996, 0.0003) },
    { id: 'l3', numero: '3', ilot: 'B', programme_id: 'g1', statut: 'reserve', surface: 280, geo_polygon: c(5.351, -4.000, 0.0003) },
    { id: 'l4', numero: '4', ilot: 'A', programme_id: 'g2', statut: 'en_cours', surface: 250, geo_polygon: c(5.360, -4.000, 0.0003) },
    { id: 'l5', numero: '5', programme_id: 'g1', statut: 'vendu', geo_polygon: [[5.35, -4]] },
    { id: 'l6', numero: '6', programme_id: 'g1', statut: 'vendu' },
    { id: 'l7', numero: '7 <i>', ilot: '', programme_id: 'g1', statut: 'disponible', geo_polygon: c(5.352, -4.000, 0.0003) }];
};
test('données : lots géoréférencés seulement, couleurs par statut, îlots regroupés par programme, enveloppe convexe, filtre, statistiques', async () => {
  const app = await ouvrirApp();
  const r = await app.page.evaluate(({ st, pr }) => {
    new Function('(' + st + ')()')(); new Function('(' + pr + ')()')(); var o = {}; FON_TER.lotsProg = '';
    var G = fonLotsGeo(); o.lots = G.lots.features.length; o.ilots = G.ilots.features.map(function (f) { return f.properties.ilot + '/' + f.properties.programme + '/' + f.properties.nb + '/' + f.properties.surface; }).sort().join(',');
    o.coul = G.lots.features.map(function (f) { return f.properties.statut + ':' + f.properties.couleur; }).join(','); o.stats = G.stats;
    var A = G.ilots.features.filter(function (f) { return f.properties.ilot === 'A' && f.properties.programme === 'Programme <A>'; })[0]; o.ferme = A.geometry.coordinates[0][0].join() === A.geometry.coordinates[0].slice(-1)[0].join(); o.sommets = A.geometry.coordinates[0].length - 1;
    o.hull = fonHullConvexe([[0, 0], [2, 0], [2, 2], [0, 2], [1, 1], [1, 0.5]]).length; o.hull2 = fonHullConvexe([[0, 0], [1, 1]]).length;
    FON_TER.lotsProg = 'g2'; var G2 = fonLotsGeo(); o.filtre = [G2.lots.features.length, G2.ilots.features.length]; FON_TER.lotsProg = '';
    o.pop = fonLotPopupHtml({ numero: '7 <i>', ilot: '', statut: 'disponible', programme: 'P <b>', nature: '' }); o.popOk = /7 &lt;i&gt;/.test(o.pop) && !/7 <i>/.test(o.pop) && /P &lt;b&gt;/.test(o.pop);
    var h = fonLotsPanneauHtml(); o.pan = /4 lot\(s\)|5 lot\(s\)/.test(h) ? 'ok' : h.slice(0, 200); o.panEsc = /Programme &lt;A&gt;/.test(h) && !/Programme <A>/.test(h); o.bouton = /Afficher les lots et îlots/.test(fonTerritoireBarreHtml());
    DATA.lots = []; o.vide = fonLotsPanneauHtml();
    return o;
  }, { st: stub.toString(), pr: PREP.toString() });
  assert.equal(r.lots, 5); assert.equal(r.ilots, 'A/Programme <A>/2/620,A/Programme B/1/250,B/Programme <A>/1/280');
  assert.equal(r.coul, 'disponible:#22c55e,vendu:#ef4444,reserve:#f59e0b,en_cours:#64748b,disponible:#22c55e'); assert.deepEqual(r.stats, { total: 5, disponible: 2, reserve: 1, vendu: 1, autre: 1 });
  assert.ok(r.ferme); assert.equal(r.sommets, 4); assert.equal(r.hull, 4); assert.equal(r.hull2, 2); assert.deepEqual(r.filtre, [1, 1]); assert.ok(r.popOk); assert.equal(r.pan, 'ok'); assert.ok(r.panEsc && r.bouton); assert.equal(r.vide, '');
});
test('carte réelle : lots et îlots affichés, masqués par le bouton, filtre programme, clic lot', { skip: !fs.existsSync(path.join(MAPLIBRE, 'maplibre-gl.js')) && 'maplibre-gl absent' }, async () => {
  const app = await ouvrirApp(); await app.page.setViewportSize({ width: 1300, height: 800 });
  await app.page.addStyleTag({ path: path.join(MAPLIBRE, 'maplibre-gl.css') }); await app.page.addScriptTag({ path: path.join(MAPLIBRE, 'maplibre-gl.js') });
  await app.page.evaluate(({ st, pr }) => {
    new Function('(' + st + ')()')(); new Function('(' + pr + ')()')(); window.__FON_TER_STYLE_HORS_LIGNE = { version: 8, sources: {}, layers: [{ id: 'bg', type: 'background', paint: { 'background-color': '#0b1220' } }] };
    DATA.couches_territoriales = []; DATA.zones_territoriales = []; DATA.secteurs_veille = []; DATA.sondages_sols = []; DATA.plans_fonciers = []; DATA.af_operations = []; DATA.dossiers_fonciers = []; DATA.parcelles = [];
    var l = document.getElementById('login-screen'); if (l) l.style.display = 'none';
    var pane = document.getElementById('tab-foncier-territoire'), n = pane; while (n && n !== document.documentElement) { n.style.display = 'block'; n.style.visibility = 'visible'; n = n.parentElement; }
    pane.classList.add('active'); FON_TER.vue = null; fonTerritoireRender();
  }, { st: stub.toString(), pr: PREP.toString() });
  await app.page.waitForFunction(() => window.FON_TER && FON_TER.pret === true, null, { timeout: 15000 });
  const r = await app.page.evaluate(() => {
    var o = {}, m = FON_TER.map; fonTerritoireDonnees(false);
    o.n = [m.getSource('lots')._data.features.length, m.getSource('ilots')._data.features.length]; o.couches = ['lots-fill', 'lots-line', 'ilots-line'].every(function (l) { return !!m.getLayer(l); }); o.vis = m.getLayoutProperty('lots-fill', 'visibility');
    FON_TER.lots = false; fonTerritoireAppliquerOptions(); o.masque = [m.getLayoutProperty('lots-fill', 'visibility'), m.getLayoutProperty('ilots-line', 'visibility')];
    FON_TER.lots = true; fonTerritoireAppliquerOptions(); o.reaffiche = m.getLayoutProperty('lots-fill', 'visibility');
    fonLotsProgramme('g2'); o.filtre = [m.getSource('lots')._data.features.length, m.getSource('ilots')._data.features.length]; o.sel = /value="g2" selected/.test(document.getElementById('fon-ter-panneau').innerHTML);
    return o;
  });
  assert.deepEqual(r.n, [5, 3]); assert.ok(r.couches); assert.notEqual(r.vis, 'none'); assert.deepEqual(r.masque, ['none', 'none']); assert.equal(r.reaffiche, 'visible'); assert.deepEqual(r.filtre, [1, 1]); assert.ok(r.sel);
});
