/* Foncier — carte du Territoire : parcelles morcelées (contour d'origine, pièces marquées, panneau, popup, bouton). */
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path'), fs = require('fs');
const { ouvrirApp, fermerNavigateur } = require('./harness');
after(fermerNavigateur);
const MAPLIBRE = process.env.MAPLIBRE_DIST || path.join(__dirname, '..', 'node_modules', 'maplibre-gl', 'dist');
const stub = () => { window.toast = function (m) { (window.__T = window.__T || []).push(m); }; window.fcDroitEcriture = function () { return true; }; window.fcEstAdmin = function () { return true; }; };
const PREP = () => {
  DATA.parcelles = [
    { id: 'P', ref: 'P-100 <b>', superficie: 1000, geo_polygon: [[5.350, -4.000], [5.350, -3.998], [5.352, -3.998], [5.352, -4.000]], decoupee_dans: ['A', 'B', 'X'] },
    { id: 'A', ref: 'P-100-A', superficie: 500, geo_polygon: [[5.350, -4.000], [5.350, -3.999], [5.352, -3.999], [5.352, -4.000]] },
    { id: 'B', ref: 'P-100-B', superficie: 520, geo_polygon: [[5.350, -3.999], [5.350, -3.998], [5.352, -3.998], [5.352, -3.999]] },
    { id: 'Z', ref: 'P-200', superficie: 300, geo_polygon: [[5.360, -4.000], [5.360, -3.999], [5.361, -3.999], [5.361, -4.000]] },
    { id: 'F', ref: 'P-300', fusionnee_dans: 'Z', geo_polygon: [[5.37, -4], [5.37, -3.9], [5.38, -3.9]] }];
};
test('données : parent exclu des actives, enfants marqués, manquants comptés, échappement, écart de surface', async () => {
  const app = await ouvrirApp();
  const r = await app.page.evaluate(({ st, pr }) => {
    new Function('(' + st + ')()')(); new Function('(' + pr + ')()')(); FON_TER.alertes = {}; var o = {};
    var M = fonParcellesMorcelees(); o.n = M.length; o.enf = M[0].enfants.length; o.manq = M[0].manquants; o.aire = M[0].aire_parent_m2 > 40000;   /* 0,002° x 0,002° ≈ 49 000 m² */
    var g = fonTerritoireGeoParcelles().features; o.actives = g.map(function (f) { return f.properties.ref; }).join('|'); o.marq = g.filter(function (f) { return f.properties.morcele === 1; }).map(function (f) { return f.properties.origine; }).join('|');
    o.geo = fonMorcelesGeo().features.map(function (f) { return f.properties.kind + ':' + f.properties.nb + ':' + f.properties.couleur; });
    var Fu = fonParcellesFusionnees(); o.fus = [Fu.length, Fu[0].parent.ref, Fu[0].vers.ref, /fusionnée dans <b>P-200/.test(fonMorcelesPopupHtml('F')), /Parcelles fusionnées \(1\)/.test(fonMorcelesPanneauHtml()), /→ P-200/.test(fonMorcelesPanneauHtml())]; o.vide0 = fonMorcelesPopupHtml('nope'); var h = fonMorcelesPanneauHtml(); o.pan = /P-100 &lt;b&gt;/.test(h) && !/P-100 <b>/.test(h) && /2 pièce/.test(h) && /1 introuvable/.test(h);
    var pop = fonMorcelesPopupHtml('P'); o.pop = /morcelée en 2/.test(pop) && /P-100-A/.test(pop) && /n'est plus actif/.test(pop); o.bouton = /contour d(&#39;|')origine/.test(fonTerritoireBarreHtml());
    DATA.parcelles = [{ id: 'Q', ref: 'Q', decoupee_dans: [] }]; o.vide = [fonParcellesMorcelees().length, fonParcellesFusionnees().length, fonMorcelesPanneauHtml()];
    return o;
  }, { st: stub.toString(), pr: PREP.toString() });
  assert.equal(r.n, 1); assert.equal(r.enf, 2); assert.equal(r.manq, 1); assert.ok(r.aire, "aire"); assert.equal(r.actives, 'P-100-A|P-100-B|P-200'); assert.equal(r.marq, 'P-100 <b>|P-100 <b>');
  assert.deepEqual(r.geo, ['morcel:2:#fbbf24', 'fusion:0:#a78bfa']); assert.deepEqual(r.fus, [1, 'P-300', 'P-200', true, true, true]); assert.equal(r.vide0, ''); assert.deepEqual([r.pan, r.pop, r.bouton], [true, true, true]); assert.deepEqual(r.vide, [0, 0, '']);
});
test('carte réelle : contour d\'origine en pointillé, pièces en ambre, masquage par le bouton', { skip: !fs.existsSync(path.join(MAPLIBRE, 'maplibre-gl.js')) && 'maplibre-gl absent' }, async () => {
  const app = await ouvrirApp(); await app.page.setViewportSize({ width: 1300, height: 800 });
  await app.page.addStyleTag({ path: path.join(MAPLIBRE, 'maplibre-gl.css') }); await app.page.addScriptTag({ path: path.join(MAPLIBRE, 'maplibre-gl.js') });
  await app.page.evaluate(({ st, pr }) => {
    new Function('(' + st + ')()')(); new Function('(' + pr + ')()')(); window.__FON_TER_STYLE_HORS_LIGNE = { version: 8, sources: {}, layers: [{ id: 'bg', type: 'background', paint: { 'background-color': '#0b1220' } }] };
    DATA.couches_territoriales = []; DATA.zones_territoriales = []; DATA.secteurs_veille = []; DATA.sondages_sols = []; DATA.plans_fonciers = []; DATA.af_operations = []; DATA.dossiers_fonciers = []; DATA.programmes = [];
    var l = document.getElementById('login-screen'); if (l) l.style.display = 'none';
    var pane = document.getElementById('tab-foncier-territoire'), n = pane; while (n && n !== document.documentElement) { n.style.display = 'block'; n.style.visibility = 'visible'; n = n.parentElement; }
    pane.classList.add('active'); FON_TER.vue = null; fonTerritoireRender();
  }, { st: stub.toString(), pr: PREP.toString() });
  await app.page.waitForFunction(() => window.FON_TER && FON_TER.pret === true, null, { timeout: 15000 });
  const r = await app.page.evaluate(() => {
    var o = {}, m = FON_TER.map; fonTerritoireDonnees(false);
    o.src = m.getSource('morcel')._data.features.length; o.couches = !!m.getLayer('morcel-line') && !!m.getLayer('morcel-fill');
    o.dash = JSON.stringify(m.getPaintProperty('morcel-line', 'line-dasharray')); o.vis = m.getLayoutProperty('morcel-line', 'visibility');
    FON_TER.morceles = false; fonTerritoireAppliquerOptions(); o.masque = m.getLayoutProperty('morcel-line', 'visibility');
    FON_TER.morceles = true; fonTerritoireAppliquerOptions(); o.reaffiche = m.getLayoutProperty('morcel-line', 'visibility');
    o.panneau = /Parcelles morcelées \(1\)/.test(fonTerritoirePanneauHtml()); fonMorcelesVoir('P'); o.voir = true;
    o.ambre = JSON.stringify(m.getPaintProperty('parc-line', 'line-color')).indexOf('#fbbf24') > 0;
    return o;
  });
  assert.equal(r.src, 2); assert.ok(r.couches && r.panneau && r.ambre); assert.equal(r.dash, '[4,3]'); assert.notEqual(r.vis, 'none'); assert.equal(r.masque, 'none'); assert.equal(r.reaffiche, 'visible');
});
