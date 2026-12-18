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

test('calibrage : diagnostic sans CSV, configuration JSON (commune et colonne), PDF vide signalé', () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'dgi-')), outil = path.join(__dirname, '..', 'tools', 'extraire_manuel_dgi.py'), fx = path.join(__dirname, 'fixtures');
  const py = function (args) { return execFileSync('python3', ['-I', outil].concat(args), { encoding: 'utf8' }); };
  // 1. Sans configuration : intitulé de commune non reconnu → diagnostic le dit, titre proposé, aucun CSV écrit.
  const diag = py([path.join(fx, 'manuel_dgi_colonnes.txt'), '--calibrer']);
  assert.match(diag, /0 commune\(s\)/); assert.match(diag, /Aucun intitulé de commune reconnu/); assert.match(diag, /PROCES-VERBAL DE LA COMMUNE DE COLONNEVILLE/);
  assert.match(diag, /plusieurs montants = 2/); assert.deepEqual(fs.readdirSync(d), []);
  // 2. Avec configuration : commune reconnue, première colonne retenue, aucune ligne rejetée.
  const csv = path.join(d, 'c.csv');
  py([path.join(fx, 'manuel_dgi_colonnes.txt'), csv, '--config', path.join(fx, 'calibrage_colonnes.json')]);
  const lignes = fs.readFileSync(csv, 'utf8').trim().split(/\r?\n/);
  assert.equal(lignes.length, 3); assert.match(lignes[1], /^COLONNEVILLE-QUARTIER-NORD;Quartier Nord;urbaine;Colonneville;;;;10000;/); assert.match(lignes[2], /;8000;/);
  // 3. Dernière colonne par configuration.
  const cfg2 = path.join(d, 'k.json'); fs.writeFileSync(cfg2, JSON.stringify(Object.assign(JSON.parse(fs.readFileSync(path.join(fx, 'calibrage_colonnes.json'), 'utf8')), { montant_index: -1 })));
  const csv2 = path.join(d, 'c2.csv'); py([path.join(fx, 'manuel_dgi_colonnes.txt'), csv2, '--config', cfg2]);
  assert.match(fs.readFileSync(csv2, 'utf8'), /;14000;/);
  // 4. Texte vide (PDF scanné) : alerte OCR.
  const vide = path.join(d, 'vide.txt'); fs.writeFileSync(vide, '\n  \n');
  assert.match(py([vide, '--calibrer']), /OCR/);
});

test('PDF réel (fixture fictive) : extraction par pdftotext, --pages conserve la numérotation', () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'dgi-')), outil = path.join(__dirname, '..', 'tools', 'extraire_manuel_dgi.py'), pdf = path.join(__dirname, 'fixtures', 'manuel_dgi_exemple.pdf');
  const csv = path.join(d, 'c.csv'), csv2 = path.join(d, 'c2.csv');
  execFileSync('python3', ['-I', outil, pdf, csv]); execFileSync('python3', ['-I', outil, pdf, csv2, '--pages', '2']);
  const tout = fs.readFileSync(csv, 'utf8'), p2 = fs.readFileSync(csv2, 'utf8');
  assert.equal(tout.trim().split(/\r?\n/).length, 4); assert.match(tout, /TESTVILLE-QUARTIER-CENTRE;Quartier Centre;urbaine;Testville;;;;25000;/);
  assert.equal(p2.trim().split(/\r?\n/).length, 2); assert.match(p2, /PAGETWO-PLATEAU;Plateau;urbaine;Pagetwo;;;;60000;.*Manuel DGI p\.2 l\.3/);
  assert.throws(() => execFileSync('python3', ['-I', outil, pdf, csv2, '--pages', '3-1'], { stdio: 'pipe' }));
});
