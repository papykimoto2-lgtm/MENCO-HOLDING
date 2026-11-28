/* Foncier — plans rattachés : calage par similitude, saisie des coordonnées, DXF vectoriel, image et PDF (pdf.js réel) calés, carte, droits. */
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), path = require('path');
const { ouvrirApp, fermerNavigateur } = require('./harness');
after(fermerNavigateur);
const PDFJS = process.env.PDFJS_DIST || path.join(__dirname, '..', 'node_modules', 'pdfjs-dist', 'build');
const stub = () => {
  window.toast = function (m) { (window.__T = window.__T || []).push(m); }; window.fcDroitEcriture = function () { return true; }; window.fcEstAdmin = function () { return true; };
  window.fcDb = async function () { return true; }; window.dbPut = async function () { return true; }; window.dbDelete = async function () { return true; }; window.syncToSupabase = function () {}; window.deleteFromSupabase = function () {}; window.logAction = async function () {};
  DATA.plans_fonciers = []; DATA.parcelles = [{ id: 'p1', ref: 'P-001' }]; DATA.programmes = [{ id: 'g1', nom: 'Programme A' }];
};
const par = (...a) => a.map(([c, v]) => c + '\n' + v).join('\n') + '\n';
const DXF = par([0, 'SECTION'], [2, 'ENTITIES'], [0, 'LWPOLYLINE'], [8, 'LOTS'], [90, 4], [70, 1], [10, 395000], [20, 590000], [10, 395200], [20, 590000], [10, 395200], [20, 590200], [10, 395000], [20, 590200], [0, 'LINE'], [8, 'AXES'], [10, 395000], [20, 590000], [11, 395300], [21, 590300], [0, 'ENDSEC'], [0, 'EOF']);
test('calage : 2 points exacts (échelle, rotation nulle, coins), 3 points avec écart, rotation 90°, points confondus, échelle improbable', async () => {
  const app = await ouvrirApp();
  const r = await app.page.evaluate(() => {
    var o = {}, ll = function (E, N) { var q = utm30ToLatLng(E, N, 30); return { lat: q[0], lng: q[1] }; };
    var P = function (px, py, E, N) { return Object.assign({ px: px, py: py }, ll(E, N)); };
    var C = fonPlanCalage([P(100, 100, 395000, 590000), P(900, 100, 395080, 590000)], 1000, 800);
    o.ech = C.m_par_pixel; o.rot = C.rotation_deg; o.rmse = C.rmse_m; var tl = utm30ToLatLng(394990, 590010, 30), br = utm30ToLatLng(395090, 589930, 30);
    o.tl = Math.abs(C.coins[0][1] - tl[0]) < 1e-6 && Math.abs(C.coins[0][0] - tl[1]) < 1e-6; o.br = Math.abs(C.coins[2][1] - br[0]) < 1e-6 && Math.abs(C.coins[2][0] - br[1]) < 1e-6;
    var C3 = fonPlanCalage([P(100, 100, 395000, 590000), P(900, 100, 395080, 590000), P(900, 700, 395085, 589940)], 1000, 800); o.rmse3 = C3.rmse_m > 0.5 && C3.rmse_m < 10;
    var R = fonPlanCalage([P(100, 100, 395000, 590000), P(900, 100, 395000, 590080)], 1000, 1000); o.rot90 = Math.abs(Math.abs(R.rotation_deg) - 90) < 0.5;
    o.confondus = fonPlanCalage([P(5, 5, 395000, 590000), P(5, 5, 395100, 590100)], 100, 100).erreurs.length;
    o.un = fonPlanCalage([P(5, 5, 395000, 590000)], 100, 100).erreurs.length;
    o.improbable = fonPlanCalage([P(0, 0, 395000, 590000), P(1, 0, 395900, 590000)], 100, 100).erreurs.length;
    return o;
  });
  assert.ok(Math.abs(r.ech - 0.1) < 1e-6); assert.equal(r.rot, 0); assert.equal(r.rmse, 0); assert.deepEqual([r.tl, r.br, r.rmse3, r.rot90], [true, true, true, true]); assert.equal(r.confondus, 1); assert.equal(r.un, 1); assert.equal(r.improbable, 1);
});
test('coordonnées saisies : lat ; lng, UTM, virgule décimale, hors pays, illisible', async () => {
  const app = await ouvrirApp();
  const r = await app.page.evaluate(() => {
    var q = fonPlanParseCoord('5.35 ; -4.0'), u = fonPlanParseCoord('395000 ; 590000', 30), v = fonPlanParseCoord('5,35 ; -4,0'), e = fonPlanParseCoord('5.35 -4.0'), c = fonPlanParseCoord('5.35,-4.0');
    return [q && q.lat, u && u.lat > 5 && u.lat < 6, v && v.lng, e && e.lat, c && c.lng, fonPlanParseCoord('45 ; -4'), fonPlanParseCoord('abc'), fonPlanParseCoord(''), fonPlanParseCoord('1;2;3')];
  });
  assert.deepEqual(r, [5.35, true, -4, 5.35, -4, null, null, null, null]);
});
test('plan DXF : lecture, rattachement, enregistrement, carte (géométries), bascule, suppression avec motif', async () => {
  const app = await ouvrirApp();
  const r = await app.page.evaluate(async ({ st, dxf }) => {
    new Function('(' + st + ')()')(); var o = {}; window.prompt = function (m) { return /UTM/.test(m) ? '30' : /Calques/.test(m) ? '' : ''; };
    o.ouvert = await fonPlanOuvrir(new File([dxf], 'lotissement.dxf')); o.nb = [FON_PLAN.nbPoly, FON_PLAN.nbLignes]; o.html = /1<\/b> polygone/.test(document.getElementById('plan-corps').innerHTML);
    document.getElementById('plan-nom').value = 'Plan lotissement <i>'; document.getElementById('plan-parcelle').value = 'p1'; document.getElementById('plan-programme').value = 'g1';
    o.court = (document.getElementById('plan-nom').value = 'ab', await fonPlanEnregistrer()); document.getElementById('plan-nom').value = 'Plan lotissement <i>';
    o.ok = await fonPlanEnregistrer(); var p = DATA.plans_fonciers[0]; o.rec = [p.type, p.parcelle_id, p.programme_id, p.actif, /^PLN-\d{4}-001$/.test(p.reference), !!p.geo, p.image === undefined];
    o.geo = fonPlansGeo().features.length; o.panneau = /Plan lotissement &lt;i&gt;/.test(fonPlansPanneauHtml()) && !/Plan lotissement <i>/.test(fonPlansPanneauHtml());
    await fonPlanBasculer(p.id); o.inactif = [p.actif, fonPlansActifs().length]; await fonPlanBasculer(p.id);
    window.prompt = function () { return 'court'; }; o.supCourt = await fonPlanSupprimer(p.id); window.prompt = function () { return 'Doublon, plan remplacé'; }; o.sup = await fonPlanSupprimer(p.id); o.reste = DATA.plans_fonciers.length;
    window.fcEstAdmin = function () { return false; }; o.nonAdmin = await fonPlanSupprimer('x');
    return o;
  }, { st: stub.toString(), dxf: DXF });
  assert.equal(r.ouvert, true); assert.deepEqual(r.nb, [1, 1]); assert.ok(r.html); assert.equal(r.court, false); assert.equal(r.ok, true);
  assert.deepEqual(r.rec, ['dxf', 'p1', 'g1', true, true, true, true]); assert.equal(r.geo, 2); assert.ok(r.panneau); assert.deepEqual(r.inactif, [false, 0]); assert.equal(r.supCourt, false); assert.equal(r.sup, true); assert.equal(r.reste, 0); assert.equal(r.nonAdmin, false);
});
test('plan image : points de calage requis, coordonnées illisibles refusées, calage enregistré avec écart, DWG refusé, format inconnu', async () => {
  const app = await ouvrirApp();
  const r = await app.page.evaluate(async ({ st }) => {
    new Function('(' + st + ')()')(); var o = {};
    var c = document.createElement('canvas'); c.width = 1000; c.height = 800; var g = c.getContext('2d'); g.fillStyle = '#eee'; g.fillRect(0, 0, 1000, 800); g.fillStyle = '#000'; g.fillRect(100, 100, 50, 50);
    var blob = await new Promise(function (res) { c.toBlob(res, 'image/png'); }); var f = new File([blob], 'plan.png', { type: 'image/png' });
    o.ouvert = await fonPlanOuvrir(f); o.dim = [FON_PLAN.w, FON_PLAN.h]; o.img = /^data:image\/jpeg/.test(FON_PLAN.image);
    document.getElementById('plan-nom').value = 'Plan image'; o.sans = await fonPlanEnregistrer();
    var ll = function (E, N) { var q = utm30ToLatLng(E, N, 30); return q[0].toFixed(7) + ' ; ' + q[1].toFixed(7); };
    FON_PLAN.pts = [{ px: 100, py: 100, txt: ll(395000, 590000) }, { px: 900, py: 100, txt: 'illisible' }]; fonPlanRendre(); document.getElementById('plan-nom').value = 'Plan image'; o.illisible = await fonPlanEnregistrer();
    FON_PLAN.pts = [{ px: 100, py: 100, txt: ll(395000, 590000) }, { px: 900, py: 100, txt: ll(395080, 590000) }]; fonPlanRendre(); document.getElementById('plan-nom').value = 'Plan image'; document.getElementById('plan-parcelle').value = 'p1';
    o.ok = await fonPlanEnregistrer(); var p = DATA.plans_fonciers[0]; o.rec = [p.type, p.parcelle_id, p.calage.points.length, p.calage.rmse_m, p.calage.m_par_pixel, p.coins.length, /^data:image\/jpeg/.test(p.image)];
    o.dwg = await fonPlanOuvrir(new File(['AC1027xxx'], 'a.dwg')); o.msgDwg = /DXF/.test((window.__T || []).slice(-1)[0]); o.inconnu = await fonPlanOuvrir(new File(['zz'], 'a.zip')); o.gros = await fonPlanOuvrir(Object.defineProperty(new File(['x'], 'g.png'), 'size', { value: 30 * 1048576 }));
    return o;
  }, { st: stub.toString() });
  assert.equal(r.ouvert, true); assert.deepEqual(r.dim, [1000, 800]); assert.ok(r.img); assert.equal(r.sans, false); assert.equal(r.illisible, false); assert.equal(r.ok, true);
  assert.deepEqual(r.rec, ['image', 'p1', 2, 0, 0.1, 4, true]); assert.equal(r.dwg, false); assert.ok(r.msgDwg); assert.equal(r.inconnu, false); assert.equal(r.gros, false);
});
test('plan PDF : pdf.js réel rend la page choisie en image calable (bibliothèque servie localement)', { skip: !fs.existsSync(path.join(PDFJS, 'pdf.min.js')) && 'pdfjs-dist absent (npm i pdfjs-dist@3.11.174 ou PDFJS_DIST)' }, async () => {
  const app = await ouvrirApp();
  await app.page.context().route('**/pdfjs-dist@3.11.174/build/**', (route) => { const f = path.join(PDFJS, route.request().url().split('/build/')[1]); route.fulfill({ status: 200, contentType: 'application/javascript', body: fs.readFileSync(f) }); });
  const pdf = '%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R 5 0 R]/Count 2>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 600 400]/Contents 4 0 R>>endobj\n4 0 obj<</Length 44>>stream\n0 0 0 rg 100 100 200 100 re f\nendstream\nendobj\n5 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 500]/Contents 4 0 R>>endobj\ntrailer<</Root 1 0 R/Size 6>>\n%%EOF';
  const r = await app.page.evaluate(async ({ st, pdf }) => {
    new Function('(' + st + ')()')(); var o = {}; window.prompt = function () { return '2'; };
    o.ouvert = await fonPlanOuvrir(new File([pdf], 'plan.pdf', { type: 'application/pdf' })); o.p = FON_PLAN && [FON_PLAN.type, FON_PLAN.page, FON_PLAN.w, FON_PLAN.h, /^data:image\/jpeg/.test(FON_PLAN.image)];
    o.msg = (window.__T || []).slice(-1)[0]; return o;
  }, { st: stub.toString(), pdf });
  assert.equal(r.ouvert, true, r.msg); assert.equal(r.p[0], 'pdf'); assert.equal(r.p[1], 2); assert.ok(r.p[2] < r.p[3]); assert.ok(r.p[4]);
});

const MAPLIBRE = process.env.MAPLIBRE_DIST || path.join(__dirname, '..', 'node_modules', 'maplibre-gl', 'dist');
test('carte réelle : plan image (source raster) et plan DXF (vecteur) ajoutés, opacité, masquage, retrait ; barre et panneau', { skip: !fs.existsSync(path.join(MAPLIBRE, 'maplibre-gl.js')) && 'maplibre-gl absent' }, async () => {
  const app = await ouvrirApp(); await app.page.setViewportSize({ width: 1300, height: 800 });
  await app.page.addStyleTag({ path: path.join(MAPLIBRE, 'maplibre-gl.css') }); await app.page.addScriptTag({ path: path.join(MAPLIBRE, 'maplibre-gl.js') });
  await app.page.evaluate(({ st }) => {
    new Function('(' + st + ')()')(); window.__FON_TER_STYLE_HORS_LIGNE = { version: 8, sources: {}, layers: [{ id: 'bg', type: 'background', paint: { 'background-color': '#0b1220' } }] };
    DATA.couches_territoriales = []; DATA.zones_territoriales = []; DATA.secteurs_veille = []; DATA.sondages_sols = []; DATA.af_operations = []; DATA.dossiers_fonciers = [];
    var l = document.getElementById('login-screen'); if (l) l.style.display = 'none';
    var pane = document.getElementById('tab-foncier-territoire'), n = pane; while (n && n !== document.documentElement) { n.style.display = 'block'; n.style.visibility = 'visible'; n = n.parentElement; }
    pane.classList.add('active'); FON_TER.vue = null; fonTerritoireRender();
  }, { st: stub.toString() });
  await app.page.waitForFunction(() => window.FON_TER && FON_TER.pret === true, null, { timeout: 15000 });
  const r = await app.page.evaluate(async () => {
    var o = {}, c = document.createElement('canvas'); c.width = 20; c.height = 20; var img = c.toDataURL('image/jpeg');
    var coins = [[-4.001, 5.351], [-4.0, 5.351], [-4.0, 5.35], [-4.001, 5.35]];
    DATA.plans_fonciers = [{ id: 'r1', nom: 'Plan image', type: 'image', actif: true, opacite: 0.7, image: img, coins: coins, calage: { rmse_m: 0.4 } },
      { id: 'v1', nom: 'Plan DXF', type: 'dxf', actif: true, geo: { type: 'FeatureCollection', features: [{ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [[[-4.0, 5.35], [-3.999, 5.35], [-3.999, 5.351], [-4.0, 5.35]]] } }] } }];
    var m = FON_TER.map; fonTerritoireDonnees(false);
    o.raster = !!m.getLayer('plan-r1') && !!m.getSource('plan-r1'); o.vec = m.getSource('plans-vec')._data.features.length; o.ordre = m.getStyle().layers.map(function (x) { return x.id; }).indexOf('plan-r1') < m.getStyle().layers.map(function (x) { return x.id; }).indexOf('plans-vec-fill');
    fonPlanOpacite('r1', 30); o.op = Math.round(m.getPaintProperty('plan-r1', 'raster-opacity') * 100);
    FON_TER.plans = false; fonTerritoirePlansMaj(); o.masque = [!!m.getLayer('plan-r1'), m.getSource('plans-vec')._data.features.length];
    FON_TER.plans = true; fonTerritoirePlansMaj(); o.reaffiche = !!m.getLayer('plan-r1');
    DATA.plans_fonciers[0].actif = false; fonTerritoirePlansMaj(); o.retire = !m.getLayer('plan-r1') && !m.getSource('plan-r1');
    o.barre = /Afficher les plans importés/.test(fonTerritoireBarreHtml()); o.panneau = /Plan image/.test(fonTerritoirePanneauHtml()) && /écart 0.4 m/.test(fonTerritoirePanneauHtml());
    return o;
  });
  assert.ok(r.raster && r.ordre && r.barre && r.panneau && r.reaffiche && r.retire); assert.equal(r.vec, 1); assert.equal(r.op, 30); assert.deepEqual(r.masque, [false, 0]);
});
