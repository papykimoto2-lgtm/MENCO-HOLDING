/* Pont ONVF → ERP : classification, application tracée et versionnée, jamais d'écrasement, lecture serveur. */
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { ouvrirApp, fermerNavigateur } = require('../tests-compta/harness');
after(fermerNavigateur);

const LIGNES = [
  { onvf_id: 'R1', commune: 'Grand-Lahou', zone: 'Centre', annee: 2025, valeur_m2: 25000, source: 'DGI 2024-2026', reference: 'ONVF:R1:2024-09-23', date_effet: '2025-01-01' },
  { onvf_id: 'R2', commune: 'Grand-Lahou', zone: 'Port', annee: 2025, valeur_m2: 12000, source: 'DGI 2024-2026', reference: 'ONVF:R2:2024-09-23', date_effet: '2025-01-01' },
  { onvf_id: 'R3', commune: 'Grand-Lahou', zone: 'Gare', annee: 2025, valeur_m2: 9000, source: 'DGI 2024-2026', reference: 'ONVF:R3:2024-09-23', date_effet: '2025-01-01' },
  { onvf_id: 'R4', commune: 'Dabou', zone: 'Nord', annee: 2025, valeur_m2: 0, source: 'x', reference: 'ONVF:R4:1' }
];

test('classification : nouveau / identique / différence locale / invalide, accents et casse ignorés', async () => {
  const app = await ouvrirApp();
  try {
    const r = await app.page.evaluate(async function (L) {
      DATA.valeurs_venales_fonciers = [];
      await fonVvEnregistrer({ commune: 'GRAND-LAHOU', zone: 'centre', annee: 2025, valeur_m2: 25000, source: 'Arrêté local' });
      await fonVvEnregistrer({ commune: 'Grand-Lahou', zone: 'Port', annee: 2025, valeur_m2: 8000, source: 'Saisie manuelle' });
      return fonOnvfClasser(L, fonVvActives()).map(function (c) { return c.l.onvf_id + ':' + c.etat; });
    }, LIGNES);
    assert.deepEqual(r, ['R1:identique', 'R2:difference_locale', 'R3:nouveau', 'R4:invalide']);
  } finally { await app.fermer(); }
});

test('application : nouveau sans motif, différence avec motif obligatoire, ancienne version conservée et tracée', async () => {
  const app = await ouvrirApp();
  try {
    const r = await app.page.evaluate(async function (L) {
      DATA.valeurs_venales_fonciers = [];
      await fonVvEnregistrer({ commune: 'Grand-Lahou', zone: 'Port', annee: 2025, valeur_m2: 8000, source: 'Saisie manuelle' });
      const cl = fonOnvfClasser(L, fonVvActives());
      const sansMotif = await fonOnvfAppliquer(cl, ['R2|2025'], '');
      const nbAvant = DATA.valeurs_venales_fonciers.length;
      const nouveau = await fonOnvfAppliquer(cl, ['R3|2025'], '');
      const diff = await fonOnvfAppliquer(cl, ['R2|2025', 'R4|2025'], 'Alignement DGI');
      const port = DATA.valeurs_venales_fonciers.filter(function (x) { return x.zone === 'Port'; }).sort(function (a, b) { return a.version - b.version; });
      const gare = DATA.valeurs_venales_fonciers.filter(function (x) { return x.zone === 'Gare'; });
      const zero = await fonOnvfAppliquer(cl, ['R4|2025'], 'm');
      // 2e passage : plus rien à faire (idempotence)
      const cl2 = fonOnvfClasser(L, fonVvActives());
      return { sansMotif: sansMotif.erreur, nbAvant: nbAvant, nouveau: nouveau, diff: diff, port: port.map(function (x) { return [x.version, x.statut, x.valeur_m2]; }),
        portRef: port[1].reference, portMotif: port[1].motif, gare: [gare.length, gare[0].reference, gare[0].source], zero: zero.erreur, etats2: cl2.map(function (c) { return c.etat; }) };
    }, LIGNES);
    assert.match(r.sansMotif, /Motif obligatoire/); assert.equal(r.nbAvant, 1);
    assert.deepEqual(r.nouveau, { ok: true, ajoutes: 1, versions: 0 });
    assert.deepEqual(r.diff, { ok: true, ajoutes: 0, versions: 1 });
    assert.deepEqual(r.port, [[1, 'remplace', 8000], [2, 'en_vigueur', 12000]]);
    assert.equal(r.portRef, 'ONVF:R2:2024-09-23'); assert.match(r.portMotif, /Alignement DGI.*ONVF:R2/);
    assert.deepEqual(r.gare, [1, 'ONVF:R3:2024-09-23', 'DGI 2024-2026']);
    assert.match(r.zero, /Aucune ligne/);
    assert.deepEqual(r.etats2, ['nouveau', 'identique', 'identique', 'invalide']);
  } finally { await app.fermer(); }
});

test('lecture serveur : erreurs claires, aucune écriture sur lecture', async () => {
  const app = await ouvrirApp();
  try {
    const r = await app.page.evaluate(async function () {
      SB.url = 'https://x.test'; SB.key = 'k'; window.sbAuth = function () { return 'jwt'; };
      const rep = function (status, body) { return Promise.resolve({ status: status, ok: status < 300, json: function () { return Promise.resolve(body); } }); };
      const essayer = async function (status, body) { window.fetch = function () { return rep(status, body); }; try { return JSON.stringify(await fonOnvfCharger(2025)); } catch (e) { return e.message; } };
      DATA.valeurs_venales_fonciers = [];
      return { ok: await essayer(200, { lignes: [], exclus: [] }), absent: await essayer(404, {}), session: await essayer(401, {}), acces: await essayer(200, { erreur: 'acces_personnel_requis' }), mauvais: await essayer(200, {}), n: DATA.valeurs_venales_fonciers.length };
    });
    assert.equal(r.ok, '{"lignes":[],"exclus":[]}'); assert.match(r.absent, /observatoire_pont_erp\.sql/); assert.match(r.session, /Session du personnel/);
    assert.match(r.acces, /Droit de lecture/); assert.match(r.mauvais, /invalide/); assert.equal(r.n, 0);
  } finally { await app.fermer(); }
});

test('rapprochement flou : suggestion seulement, chiffres et commune verrouillés, rattachement explicite', async () => {
  const app = await ouvrirApp();
  try {
    const r = await app.page.evaluate(async function () {
      const sc = fonOnvfScoreZone;
      const scores = {
        romain: sc('Riviera II', 'Riviera 2'), accent: sc('Cité des Arts', 'Cite Arts'), faute: sc('Riviera Palmeraie', 'Riviera Palmeraye'),
        chiffre: sc('Riviera 2', 'Riviera 3'), long: sc('Riviera', 'Riviera Golf'), vide: sc('', 'Centre')
      };
      DATA.valeurs_venales_fonciers = [];
      await fonVvEnregistrer({ commune: 'Cocody', zone: 'Riviera Palmeraie', annee: 2025, valeur_m2: 80000, source: 'Saisie manuelle' });
      await fonVvEnregistrer({ commune: 'Yopougon', zone: 'Riviera Palmeraye', annee: 2025, valeur_m2: 1, source: 'autre commune' });
      const L = [{ onvf_id: 'Z1', commune: 'Cocody', zone: 'Riviera Palmeraye', annee: 2025, valeur_m2: 90000, source: 'DGI', reference: 'ONVF:Z1:v1', date_effet: '2025-01-01' }];
      const cl = fonOnvfClasser(L, fonVvActives());
      const proches = cl[0].proches.map(function (p) { return p.ex.zone + '|' + p.ex.commune; });
      const etat = cl[0].etat;
      // sans rattachement : nouvelle zone, aucune version ajoutée à l'existante
      await fonOnvfAppliquer(cl, ['Z1|2025'], '');
      const sansRatt = DATA.valeurs_venales_fonciers.filter(function (x) { return x.commune === 'Cocody'; }).map(function (x) { return x.zone; }).sort();
      // avec rattachement explicite : nouvelle version de la zone existante, motif obligatoire
      DATA.valeurs_venales_fonciers = [];
      await fonVvEnregistrer({ commune: 'Cocody', zone: 'Riviera Palmeraie', annee: 2025, valeur_m2: 80000, source: 'Saisie manuelle' });
      const cl2 = fonOnvfClasser(L, fonVvActives()); cl2[0].rattache = 0;
      const sansMotif = await fonOnvfAppliquer(cl2, ['Z1|2025'], '');
      const ok = await fonOnvfAppliquer(cl2, ['Z1|2025'], 'Alignement');
      const vers = DATA.valeurs_venales_fonciers.filter(function (x) { return x.commune === 'Cocody'; }).map(function (x) { return x.zone + ':' + x.version; }).sort();
      return { scores, proches, etat, sansRatt, sansMotif: !!sansMotif.erreur, versions: ok.versions, vers };
    });
    assert.equal(r.scores.romain, 1); assert.ok(r.scores.accent >= 0.85); assert.ok(r.scores.faute >= 0.85);
    assert.equal(r.scores.chiffre, 0); assert.ok(r.scores.long < 0.85); assert.equal(r.scores.vide, 0);
    assert.deepEqual(r.proches, ['Riviera Palmeraie|Cocody']);
    assert.equal(r.etat, 'nouveau');
    assert.deepEqual(r.sansRatt, ['Riviera Palmeraie', 'Riviera Palmeraye']);
    assert.equal(r.sansMotif, true); assert.equal(r.versions, 1);
    assert.deepEqual(r.vers, ['Riviera Palmeraie:1', 'Riviera Palmeraie:2']);
  } finally { await app.fermer(); }
});
