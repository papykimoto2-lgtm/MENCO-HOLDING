/* Foncier — import DXF : polylignes fermées, POLYLINE/VERTEX, LINE refermées, unités, calques, DWG/PDF aiguillés, garde-fous. */
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { ouvrirApp, fermerNavigateur } = require('./harness');
after(fermerNavigateur);
const stub = () => {
  window.toast = function (m, t) { (window.__T = window.__T || []).push(m); }; window.fcDroitEcriture = function () { return true; };
  window.fcDb = async function () { return true; }; window.dbPut = async function () { return true; }; window.syncToSupabase = function () {}; window.logAction = async function () {};
};
const par = (...a) => a.map(([c, v]) => c + '\n' + v).join('\n') + '\n';
const lw = (couche, clos, pts) => par([0, 'LWPOLYLINE'], [8, couche], [90, pts.length], [70, clos], ...pts.flatMap(([x, y]) => [[10, x], [20, y]]));
const ligne = (couche, a, b) => par([0, 'LINE'], [8, couche], [10, a[0]], [20, a[1]], [11, b[0]], [21, b[1]]);
const DXF = par([0, 'SECTION'], [2, 'HEADER'], [9, '$INSUNITS'], [70, 6], [0, 'ENDSEC'], [0, 'SECTION'], [2, 'ENTITIES'])
  + lw('PUD', 1, [[395000, 590000], [395200, 590000], [395200, 590200], [395000, 590200]])
  + par([0, 'POLYLINE'], [8, 'ZAD'], [70, 1], [0, 'VERTEX'], [8, 'ZAD'], [10, 396000], [20, 591000], [0, 'VERTEX'], [8, 'ZAD'], [10, 396100], [20, 591000], [0, 'VERTEX'], [8, 'ZAD'], [10, 396100], [20, 591100], [0, 'SEQEND'])
  + ligne('LOTS', [395500, 590500], [395600, 590500]) + ligne('LOTS', [395600, 590500], [395600, 590600]) + ligne('LOTS', [395600, 590600], [395500, 590600]) + ligne('LOTS', [395500, 590600], [395500, 590500])
  + ligne('AXES', [395000, 590000], [395300, 590300]) + lw('PUD', 0, [[395000, 590500], [395100, 590500], [395100, 590550]])
  + par([0, 'CIRCLE'], [8, 'PUD'], [10, 1], [20, 1], [40, 5], [0, 'INSERT'], [8, 'PUD'], [2, 'BLOC']) + par([0, 'ENDSEC'], [0, 'EOF']);
test('lecture : polygones fermés (LWPOLYLINE, POLYLINE, LINE refermées), lignes ouvertes, ignorés comptés, calques', async () => {
  const app = await ouvrirApp();
  const r = await app.page.evaluate(({ dxf }) => {
    var R = fonDxfLire(dxf), o = {}; o.err = R.erreurs.length; o.projete = R.projete; o.unite = R.unite;
    o.couches = Object.keys(R.couches).sort().map(function (c) { return c + ':' + R.couches[c].polygones + '/' + R.couches[c].lignes; }).join(',');
    o.ign = Object.keys(R.ignores).sort().join(','); o.lots = R.entites.filter(function (e) { return e.couche === 'LOTS' && e.type === 'poly'; })[0].pts.length;
    var G = fonDxfVersGeoJSON(R, { zone: 30 }); o.nPoly = G.geojson.features.length; var c = G.geojson.features[0].geometry.coordinates[0]; o.ferme = c[0][0] === c[c.length - 1][0]; o.lat = c[0][1] > 5 && c[0][1] < 6; o.lng = c[0][0] > -4.5 && c[0][0] < -3.5;
    o.seulZad = fonDxfVersGeoJSON(R, { zone: 30, couches: ['ZAD'] }).geojson.features.length; o.avecLignes = fonDxfVersGeoJSON(R, { zone: 30, lignes: true }).geojson.features.length;
    o.mm = (function () { var t = dxf.replace('$INSUNITS\n70\n6', '$INSUNITS\n70\n4'); return fonDxfLire(t).facteur; })();
    o.horsPays = fonDxfVersGeoJSON(R, { zone: 29 }).hors;
    return o;
  }, { dxf: DXF });
  assert.equal(r.err, 0); assert.equal(r.projete, true); assert.equal(r.unite, 6);
  assert.equal(r.couches, 'AXES:0/1,LOTS:1/0,PUD:1/1,ZAD:1/0'); assert.equal(r.ign, 'CIRCLE,INSERT'); assert.equal(r.lots, 4);
  assert.equal(r.nPoly, 3); assert.ok(r.ferme && r.lat && r.lng); assert.equal(r.seulZad, 1); assert.equal(r.avecLignes, 5); assert.equal(r.mm, 0.001);
});
test('garde-fous : DXF géographique, fichier non DXF, vide, trop de points, DWG détecté, PDF et image aiguillés', async () => {
  const app = await ouvrirApp();
  const r = await app.page.evaluate(async ({ dxf }) => {
    var o = {}; var geo = fonDxfLire(dxf.replace(/395000/g, '-3.95').replace(/395200/g, '-3.94').replace(/590000/g, '5.35').replace(/590200/g, '5.36').replace(/395500|395600|396000|396100|395100|395300/g, '-3.93').replace(/590500|590600|591000|591100|590550|590300/g, '5.37'));
    o.geoProjete = geo.projete; o.geoPays = fonDxfVersGeoJSON(geo, {}).hors;
    o.binaire = fonDxfLire('AC1027\u0000\u0000binaire').erreurs.length; o.vide = fonDxfLire('0\nSECTION\n2\nENTITIES\n0\nENDSEC\n0\nEOF\n').erreurs.length;
    var T = async function (nom, contenu) { return fonFichierCaoType(new File([contenu], nom)); };
    o.types = [await T('plan.dwg', 'x'), await T('a.bin', 'AC1032xxxx'), await T('plan.PDF', 'x'), await T('b', '%PDF-1.7'), await T('plan.dxf', '0\nSECTION'), await T('c.PNG', 'x'), await T('d.txt', 'x')].join(',');
    o.msgDwg = /Enregistrer sous → DXF/.test(FON_DWG_MSG);
    return o;
  }, { dxf: DXF });
  assert.equal(r.geoProjete, false); assert.equal(r.geoPays, 0); assert.ok(r.binaire >= 1 && r.vide >= 1); assert.equal(r.types, 'dwg,dwg,pdf,pdf,dxf,image,'); assert.ok(r.msgDwg);
});
test('import de couche : DXF → zones enregistrées ; DWG, PDF refusés avec message ; fuseau invalide', async () => {
  const app = await ouvrirApp();
  const r = await app.page.evaluate(async ({ st, dxf }) => {
    new Function('(' + st + ')()')(); var o = {};
    DATA.couches_territoriales = [{ id: 'c1', reference: 'COU-1', nom: 'PUd', type: 'pud', source: 'Mairie', date_source: '2024-01-01', version: '1', statut: 'indicatif' }]; DATA.zones_territoriales = []; DATA.audits_fonciers = []; DATA.secteurs_veille = [];
    window.confirm = function () { return true; }; window.prompt = function (m) { return /UTM/.test(m) ? '30' : ''; };
    o.ok = await fonTerritoireImporterDxf('c1', new File([dxf], 'pud.dxf')); o.nb = DATA.zones_territoriales.length; o.cat = DATA.zones_territoriales[0] && DATA.zones_territoriales[0].categorie;
    window.prompt = function (m) { return /UTM/.test(m) ? '31' : ''; }; o.zone = await fonTerritoireImporterDxf('c1', new File([dxf], 'pud.dxf')); o.msgZone = (window.__T || []).slice(-1)[0];
    window.prompt = function () { return null; }; o.annule = await fonTerritoireImporterDxf('c1', new File([dxf], 'pud.dxf'));
    window.prompt = function (m) { return /UTM/.test(m) ? '29' : ''; }; o.z29 = await fonTerritoireImporterDxf('c1', new File([dxf], 'pud.dxf')); o.msg29 = (window.__T || []).slice(-1)[0];
    return o;
  }, { st: stub.toString(), dxf: DXF });
  assert.equal(r.ok !== false, true); assert.equal(r.nb, 3); assert.equal(r.cat, 'info'); assert.equal(r.zone, false); assert.match(r.msgZone, /invalide/); assert.equal(r.annule, false); assert.equal(r.z29, false); assert.match(r.msg29, /hors de la Côte|Côte d'Ivoire/);
});
