/* Extraction du manuel DGI : le CSV candidat est importable tel quel (brouillons), et tout ce qui est douteux va au rapport. */
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path'), { execFileSync } = require('child_process');
const { ouvrirApp, fermerNavigateur } = require('../tests-compta/harness');
after(fermerNavigateur);

test('extraction : CSV candidat valide pour l\'import, douteux au rapport, aucune valeur inventée', async () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'dgi-')), csv = path.join(d, 'c.csv'), rap = path.join(d, 'r.txt');
  execFileSync('python3', ['-I', path.join(__dirname, '..', 'tools', 'extraire_manuel_dgi.py'), path.join(__dirname, 'fixtures', 'manuel_dgi_exemple.txt'), csv, rap]);
  const texte = fs.readFileSync(csv, 'utf8'), rapport = fs.readFileSync(rap, 'utf8');
  assert.match(rapport, /5 ligne\(s\) retenue\(s\), 2 commune\(s\), 3 point\(s\)/);
  assert.match(rapport, /Lotissement Nord - Sud/); assert.match(rapport, /3500/); assert.doesNotMatch(texte, /Lotissement|3500|18000/);
  const app = await ouvrirApp();
  try {
    const r = await app.page.evaluate(function (t) {
      const p = fonOnvfParserCsv(t); const A = fonOnvfAnalyserImport(p.lignes, []);
      return { erreur: p.erreur || null, n: A.length, etats: A.map(function (a) { return a.erreurs.length ? 'invalide:' + a.erreurs.join('|') : (a.doublon || 'valide'); }),
        statuts: A.map(function (a) { return a.data.statut; }), val: A.map(function (a) { return a.data.valeur_dgi_m2; }), fin: A[0].data.date_fin, vs: A[0].data.version_source };
    }, texte);
    assert.equal(r.erreur, null); assert.equal(r.n, 5);
    assert.deepEqual(r.etats, ['valide', 'valide', 'valide', 'valide', 'valide']);
    assert.deepEqual(r.statuts, ['brouillon', 'brouillon', 'brouillon', 'brouillon', 'brouillon']);
    assert.deepEqual(r.val, [25000, 12000, 9000, 26000, 60000]); assert.equal(r.fin, '2026-12-31'); assert.equal(r.vs, '2024-09-23');
  } finally { await app.fermer(); }
});
