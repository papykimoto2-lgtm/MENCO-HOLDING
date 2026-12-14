/* Pont SketchUp de l'éditeur de plans : export DXF 3D / STL, import OBJ / STL dans la vue 3D. */
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { ouvrirApp, fermerNavigateur } = require('./harness');
after(fermerNavigateur);

const amorcer = () => {
  ED.mode = 'masse'; ED.modeles3d = [];
  ED.elements = [
    { id: 'b1', type: 'batiment', niv: 0, x: 0, y: 0, w: 10, h: 8, etages: 2, label: 'Villa é' },
    { id: 'l1', type: 'lot', niv: 0, label: 'Lot 1', points: [{ x: 20, y: 0 }, { x: 40, y: 0 }, { x: 40, y: 20 }, { x: 30, y: 10 }, { x: 20, y: 20 }] }
  ];
};
const CUBE_OBJ = ['# cube 100 cm, Y vertical', 'v 0 0 0', 'v 100 0 0', 'v 100 0 -100', 'v 0 0 -100', 'v 0 100 0', 'v 100 100 0', 'v 100 100 -100', 'v 0 100 -100',
  'f 1 2 3 4', 'f 5 6 7 8', 'f 1 2 6 5', 'f 2 3 7 6', 'f 3 4 8 7', 'f 4 1 5 8'].join('\n');

test('export DXF : calques par type, 3DFACE, mètres, y inversé, accents retirés, lot concave triangulé', async () => {
  const app = await ouvrirApp();
  try {
    const r = await app.page.evaluate((a) => { (new Function('return ' + a))()(); const t = archiSkpDxfTexte();
      return { t, faces: (t.match(/\n3DFACE\n/g) || []).length }; }, amorcer.toString());
    assert.match(r.t, /\$INSUNITS\n70\n6/);
    assert.match(r.t, /\nMENKO_BATIMENT\n/); assert.match(r.t, /\nMENKO_LOT\n/);
    assert.ok(r.faces >= 5 + 5 + 3, 'bâtiment (5 faces + toit) et lot (dessus triangulé + 5 côtés) : ' + r.faces);
    assert.match(r.t, /-8\.0000/, 'y inversé');
    assert.match(r.t, /Villa e/); assert.doesNotMatch(r.t, /é/);
    assert.ok(r.t.endsWith('0\nEOF\n'));
  } finally { await app.page.close(); }
});

test('export STL binaire : en-tête cohérent avec le nombre de triangles, plan vide refusé', async () => {
  const app = await ouvrirApp();
  try {
    const r = await app.page.evaluate((a) => { (new Function('return ' + a))()(); const b = archiSkpStlBuffer(); const dv = new DataView(b);
      return { len: b.byteLength, n: dv.getUint32(80, true) }; }, amorcer.toString());
    assert.equal(r.len, 84 + r.n * 50); assert.ok(r.n >= 12);
    const vide = await app.page.evaluate(() => { ED.elements = []; ED.modeles3d = []; let tel = 0; const o = URL.createObjectURL; URL.createObjectURL = function () { tel++; return o.apply(URL, arguments); }; archiSkpExportDXF(); archiSkpExportSTL(); return tel; });
    assert.equal(vide, 0, 'plan vide : aucun fichier produit');
  } finally { await app.page.close(); }
});

test('import OBJ SketchUp (cm, Y vertical) : cube 1 m posé au sol, centré, 12 triangles', async () => {
  const app = await ouvrirApp();
  try {
    const r = await app.page.evaluate((obj) => { const b = archiSkpParserOBJ(obj); const m = archiSkpConvertir(b, 0.01, 'y');
      let zmin = 9, zmax = -9, xmin = 9, xmax = -9; for (let i = 0; i < m.v.length; i += 3) { xmin = Math.min(xmin, m.v[i]); xmax = Math.max(xmax, m.v[i]); zmin = Math.min(zmin, m.v[i + 2]); zmax = Math.max(zmax, m.v[i + 2]); }
      return { tris: b.f.length / 3, bx: m.bx, by: m.by, bz: m.bz, zmin, zmax, xmin, xmax }; }, CUBE_OBJ);
    assert.equal(r.tris, 12);
    assert.deepEqual([r.bx, r.by, r.bz].map(v => Math.round(v * 100) / 100), [1, 1, 1]);
    assert.equal(r.zmin, 0); assert.equal(r.zmax, 1); assert.equal(r.xmin, -0.5); assert.equal(r.xmax, 0.5);
  } finally { await app.page.close(); }
});

test('import STL ASCII et binaire : sommets dédoublonnés', async () => {
  const app = await ouvrirApp();
  try {
    const r = await app.page.evaluate(() => {
      const asc = 'solid x\nfacet normal 0 0 1\nouter loop\nvertex 0 0 0\nvertex 1 0 0\nvertex 0 1 0\nendloop\nendfacet\nfacet normal 0 0 1\nouter loop\nvertex 1 0 0\nvertex 1 1 0\nvertex 0 1 0\nendloop\nendfacet\nendsolid';
      const a = archiSkpParserSTL(new TextEncoder().encode(asc).buffer);
      const bin = new ArrayBuffer(84 + 50), dv = new DataView(bin); dv.setUint32(80, 1, true);
      [0, 0, 0, 2, 0, 0, 0, 2, 0].forEach((v, i) => dv.setFloat32(96 + i * 4, v, true));
      const b = archiSkpParserSTL(bin);
      return { aT: a.f.length / 3, aV: a.v.length / 3, bT: b.f.length / 3, bV: b.v.length / 3 };
    });
    assert.deepEqual(r, { aT: 2, aV: 4, bT: 1, bV: 3 });
  } finally { await app.page.close(); }
});

test('pose du modèle : vue 3D sans erreur, sauvegardé avec le dessin, nouveau plan le vide', async () => {
  const app = await ouvrirApp();
  const erreurs = []; app.page.on('pageerror', e => erreurs.push(String(e)));
  try {
    const r = await app.page.evaluate(async (obj) => {
      ED.mode = 'masse'; ED.elements = [{ id: 'b1', type: 'batiment', niv: 0, x: 0, y: 0, w: 10, h: 8, etages: 1 }]; ED.modeles3d = [];
      archiOuvrirSketchUp();
      document.getElementById('skp-unite').value = '0.01';
      document.getElementById('skp-axe').value = 'y';
      archiSkpPlacer(); /* sans fichier : ne fait rien */
      const ap = ED.modeles3d.length;
      /* simulation du fichier choisi */
      const f = new File([obj], 'cube.obj'); const dt = new DataTransfer(); dt.items.add(f); const inp = document.getElementById('skp-file'); inp.files = dt.files;
      archiSkpFichier(inp); await new Promise(r => setTimeout(r, 300));
      const ok = !document.getElementById('skp-btn-ok').disabled;
      archiSkpPlacer();
      const ser = _archiSerialiserDessin();
      return { ap, ok, n: ED.modeles3d.length, ser: ser.modeles3d.length, vue: ED.view, tris: ED.modeles3d[0].f.length / 3 };
    }, CUBE_OBJ);
    assert.equal(r.ap, 0); assert.equal(r.ok, true); assert.equal(r.n, 1); assert.equal(r.ser, 1); assert.equal(r.vue, '3d'); assert.equal(r.tris, 12);
    const rr = await app.page.evaluate(() => { archi3DRedraw(); const c = document.getElementById('archi-canvas-3d'); return !!c && c.width > 0; });
    assert.equal(rr, true);
    await app.page.evaluate(() => { window.confirm = () => true; archiNouveauPlan(); });
    assert.equal(await app.page.evaluate(() => ED.modeles3d.length), 0);
    assert.deepEqual(erreurs, []);
  } finally { await app.page.close(); }
});

test('plafond : au-delà de 20 000 triangles le bouton de pose reste inactif et le rapport l\'explique', async () => {
  const app = await ouvrirApp();
  try {
    const r = await app.page.evaluate(async () => {
      ED.modeles3d = []; archiOuvrirSketchUp();
      const obj = 'v 0 0 0\nv 1 0 0\nv 0 1 0\n' + Array.from({ length: 20001 }, () => 'f 1 2 3').join('\n');
      const dt = new DataTransfer(); dt.items.add(new File([obj], 'gros.obj')); const inp = document.getElementById('skp-file'); inp.files = dt.files;
      archiSkpFichier(inp); await new Promise(r => setTimeout(r, 400));
      return { off: document.getElementById('skp-btn-ok').disabled, txt: document.getElementById('skp-rapport').textContent, n: ED.modeles3d.length };
    });
    assert.equal(r.off, true); assert.match(r.txt, /dépasse la limite de 20000/); assert.equal(r.n, 0);
  } finally { await app.page.close(); }
});
