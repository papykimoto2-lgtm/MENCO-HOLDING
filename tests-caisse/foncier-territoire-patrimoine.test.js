/* Territoire : indicateurs de patrimoine — répartition commune / sous-préfecture, évolution par année, valeur (coût, estimation, plus-value latente). */
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { ouvrirApp, fermerNavigateur } = require('./harness');
after(fermerNavigateur);

async function jeu(page, nbComp) {
  await page.evaluate((nbComp) => {
    var P = function (id, o) { return Object.assign({ id: id, ref: id, statut: 'acquis', superficie: 1000, commune: 'Bingerville', sous_prefecture: 'Bingerville', prix_acq: 10000000, date_acquisition: '2021-03-01' }, o); };
    DATA.parcelles = [P('A'), P('B', { commune: 'Grand-Bassam', sous_prefecture: 'Bassam', superficie: 3000, prix_acq: 20000000, date_acquisition: '2022-05-01', frais_notaire: 1000000 }),
      P('C', { commune: '', sous_prefecture: '', superficie: 500, prix_acq: 0, date_acquisition: '', date_titre: '2023-02-01' }), P('D', { statut: 'prospection' }), P('E', { statut: 'vendu' }), P('F', { superficie: 0, date_acquisition: '', date_titre: '', created_at: '' })];
    DATA.cessions_foncieres = []; DATA.lots = [];
    for (var i = 0; i < nbComp; i++) DATA.lots.push({ id: 'l' + i, type: 'terrain', surface: 100, prix: 100 * (20000 + i * 1000), prix_m2: 20000 + i * 1000 });
  }, nbComp);
}

test('répartition : détenues seulement, communes et sous-préfectures, « Non renseignée » regroupée, parts en surface', async () => {
  const app = await ouvrirApp(); await jeu(app.page, 0);
  const r = await app.page.evaluate(() => { var P = fonTerritoirePatrimoine(DATA.parcelles); return { n: P.n, m2: P.m2, pros: P.prospection, vend: P.vendues, com: P.par_commune.map((g) => [g.nom, g.n, g.m2]), sec: P.par_secteur.map((g) => g.nom) }; });
  assert.equal(r.n, 4); assert.equal(r.pros, 1); assert.equal(r.vend, 1); assert.equal(r.m2, 4500);
  assert.deepEqual(r.com, [['Grand-Bassam', 1, 3000], ['Bingerville', 2, 1000], ['Non renseignée', 1, 500]], 'tri par surface, « Non renseignée » en dernier');
  assert.equal(r.sec[r.sec.length - 1], 'Non renseignée');
});

test('évolution : acquisitions par année avec cumul ; dates de repli et parcelles sans date signalées', async () => {
  const app = await ouvrirApp(); await jeu(app.page, 0);
  const r = await app.page.evaluate(() => { var P = fonTerritoirePatrimoine(DATA.parcelles); return { an: P.par_annee.map((g) => [g.annee, g.n, g.cumul_n, g.cumul_m2, g.cout]), repli: P.dates_repli, sans: P.sans_date, notes: P.notes.join(' | ') }; });
  assert.deepEqual(r.an, [['2021', 1, 1, 1000, 10000000], ['2022', 1, 2, 4000, 21000000], ['2023', 1, 3, 4500, 0]]);
  assert.equal(r.repli, 1); assert.equal(r.sans, 1); assert.match(r.notes, /faute de mieux/); assert.match(r.notes, /sans date exploitable/);
});

test('valeur : coût par la règle unique ; sans comparable, valeur « non évaluable » ; totaux jamais présentés comme complets', async () => {
  const app = await ouvrirApp(); await jeu(app.page, 0);
  const r = await app.page.evaluate(() => { var P = fonTerritoirePatrimoine(DATA.parcelles); return { v: P.valeur, notes: P.notes.join(' | '), html: fonTerritoirePatrimoineHtml(P) }; });
  assert.equal(r.v.cout, 41000000); assert.equal(r.v.nb_cout, 3); assert.equal(r.v.nb_sans_cout, 1); assert.equal(r.v.nb_estimees, 0); assert.equal(r.v.fiab, 'signal');
  assert.match(r.notes, /sans coût d'acquisition/); assert.match(r.html, /non évaluable/); assert.match(r.html, /pas une valeur vénale/);
});

test('valeur estimée par comparables : plus-value latente sur les seules parcelles avec coût et estimation ; « probable » seulement si tout est estimé avec ≥ 5 comparables', async () => {
  const app = await ouvrirApp(); await jeu(app.page, 6);
  const r = await app.page.evaluate(() => { var P = fonTerritoirePatrimoine(DATA.parcelles), V = P.valeur; return { est: V.nb_estimees, sans: V.nb_sans_estimation, pvn: V.nb_pv, fiab: V.fiab, estimee: Math.round(V.estimee), pv: Math.round(V.pv), min: Math.round(V.min), max: Math.round(V.max) }; });
  assert.equal(r.est, 3); assert.equal(r.sans, 1, 'la parcelle sans superficie n\'est pas estimable'); assert.equal(r.fiab, 'signal', 'une parcelle sans estimation : jamais « probable »');
  assert.equal(r.pvn, 2, 'plus-value : seulement A et B (coût + estimation)'); assert.ok(r.min <= r.estimee && r.estimee <= r.max);
  /* médiane des 6 comparables = 22 500 F/m² ; A : 1000 × 22 500 − 10 M ; B : 3000 × 22 500 − 21 M */
  assert.equal(r.pv, (1000 * 22500 - 10000000) + (3000 * 22500 - 21000000));
  await app.page.evaluate(() => { DATA.parcelles = DATA.parcelles.filter((p) => ['A', 'B'].indexOf(p.id) >= 0); });
  assert.equal(await app.page.evaluate(() => fonTerritoirePatrimoine(DATA.parcelles).valeur.fiab), 'probable');
  await app.page.evaluate(() => { DATA.lots = DATA.lots.slice(0, 3); });
  assert.equal(await app.page.evaluate(() => fonTerritoirePatrimoine(DATA.parcelles).valeur.fiab), 'signal', 'moins de 5 comparables');
});

test('affichage : tuiles, deux répartitions, évolution, notes', async () => {
  const app = await ouvrirApp(); await jeu(app.page, 6);
  const h = await app.page.evaluate(() => fonTerritoirePatrimoineHtml(fonTerritoirePatrimoine(DATA.parcelles)));
  assert.match(h, /Coût d'acquisition/); assert.match(h, /Valeur estimée \(comparables\)/); assert.match(h, /Plus-value latente \(indicative\)/); assert.match(h, /Répartition par commune/); assert.match(h, /Répartition par sous-préfecture/);
  assert.match(h, /Évolution du patrimoine/); assert.match(h, /Grand-Bassam/); assert.match(h, /1 prospection\(s\) et 1 parcelle\(s\) vendue/);
  assert.match(await app.page.evaluate(() => fonTerritoirePatrimoineHtml(fonTerritoirePatrimoine([]))), /Aucune parcelle détenue/);
});
