/* Territoire : densité de population, recherche de parcelles, lotissement d'une parcelle. */
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { ouvrirApp, fermerNavigateur } = require('./harness');
after(fermerNavigateur);

const carre = (lat, lng, d) => [[lat, lng], [lat, lng + d], [lat + d, lng + d], [lat + d, lng]];

async function prep(page) {
  await page.evaluate((A) => {
    window.toast = function (m) { (window.__T = window.__T || []).push(m); }; window.logAction = async function (a, b) { (window.__L = window.__L || []).push(a + ' ' + b); };
    window.dbPut = async function () {}; window.syncToSupabase = function () {}; window.fcDroitEcriture = function () { return true; }; APP.currentUser = APP.currentUser || { nom: 'Direction' };
    var src = { source: 'RGPH 2021', date_source: '2021-12-31', version: '1' };
    DATA.couches_territoriales = [Object.assign({ id: 'cs', reference: 'C1', nom: 'SDUGA', type: 'sduga', statut: 'officiel' }, src), Object.assign({ id: 'cp', reference: 'C2', nom: 'Densité RGPH', type: 'population', statut: 'indicatif' }, src)];
    var z = (id, c, nom, cat, rg, pr) => ({ id: id, couche_id: c, nom: nom, categorie: cat, anneaux: [rg], bbox: [Math.min(...rg.map((q) => q[0])), Math.min(...rg.map((q) => q[1])), Math.max(...rg.map((q) => q[0])), Math.max(...rg.map((q) => q[1]))], proprietes: pr || {} });
    DATA.zones_territoriales = [z('zd1', 'cp', 'Sous-préfecture A', 'info', A.grand, { densite: '850' }), z('zd2', 'cp', 'Quartier dense', 'info', A.petit, { population: '60000', superficie_km2: '10' }), z('zi', 'cs', 'Réserve', 'interdit', A.reserve)];
    DATA.params = { id: 'main' }; DATA.programmes = []; DATA.lots = []; DATA.dossiers_fonciers = []; DATA.audits_fonciers = [];
    var P = (id, ref, o) => Object.assign({ id: id, ref: ref, statut: 'acquis', superficie: 30000, commune: 'Bingerville', geo_polygon: null }, o);
    DATA.parcelles = [P('p1', 'P-LIBRE', { geo_polygon: A.p1 }), P('p2', 'P-DENSE', { superficie: 8000, geo_polygon: A.p2, commune: 'Abobo' }), P('p3', 'P-RESERVE', { geo_polygon: A.p3 }), P('p4', 'P-PETITE', { superficie: 900, geo_polygon: A.p1 }),
      P('p5', 'P-PROGRAMME', { programme_id: 'pg', geo_polygon: A.p1 }), P('p6', 'P-PROSPECT', { statut: 'prospection', geo_polygon: A.p1 }), P('p7', 'P-SANSCONTOUR', {}), P('p8', 'P-SANSDENSITE', { commune: 'Inconnue', superficie: 5000, geo_polygon: A.p8 })];
    DATA.params.territoire_densites = {};
    return true;
  }, { grand: carre(5.0, -4.2, 0.6), petit: carre(5.300, -4.000, 0.01), reserve: carre(5.330, -4.000, 0.01), p1: carre(5.100, -4.100, 0.003), p2: carre(5.302, -3.998, 0.003), p3: carre(5.332, -3.998, 0.003), p8: carre(6.5, -3.0, 0.002) });
}

test('densité : lue dans la couche (densité du fichier ou population ÷ superficie), la plus petite zone l\'emporte, inconnue sinon', async () => {
  const app = await ouvrirApp(); await prep(app.page);
  const r = await app.page.evaluate(() => ({ grand: fonTerritoireDensiteLieu(5.1, -4.0, ''), dense: fonTerritoireDensiteLieu(5.304, -3.996, ''), hors: fonTerritoireDensiteLieu(6.5, -3.0, 'Inconnue'), zone: fonTerritoireDensiteZone(DATA.zones_territoriales[1]),
    cl: [fonTerritoireDensiteClasse(50), fonTerritoireDensiteClasse(500), fonTerritoireDensiteClasse(3000), fonTerritoireDensiteClasse(9000)], txt: fonTerritoireDensiteTexte(null) }));
  assert.equal(r.grand.valeur, 850); assert.equal(r.grand.origine, 'densité du fichier'); assert.equal(r.grand.fiab, 'probable'); assert.match(r.grand.source, /Densité RGPH — Sous-préfecture A/); assert.equal(r.grand.annee, '2021');
  assert.equal(r.dense.valeur, 6000, 'la petite zone (60 000 hab ÷ 10 km²) prime sur la grande'); assert.equal(r.zone.origine, 'population ÷ superficie'); assert.equal(r.hors, null);
  assert.deepEqual(r.cl, ['rural, peu dense', 'périurbain', 'urbain', 'très dense']); assert.equal(r.txt, 'densité inconnue');
});

test('table par commune : source et année obligatoires, validation, journal ; la couche prime ; retrait', async () => {
  const app = await ouvrirApp(); await prep(app.page);
  const r = await app.page.evaluate(async () => {
    var ko = [await fonTerritoireDensiteCommuneEnregistrer('Abobo', 5000, '', 2021), await fonTerritoireDensiteCommuneEnregistrer('Abobo', -3, 'RGPH', 2021), await fonTerritoireDensiteCommuneEnregistrer('', 5, 'RGPH', 2021), await fonTerritoireDensiteCommuneEnregistrer('Abobo', 5000, 'RGPH', 1800)];
    var ok = await fonTerritoireDensiteCommuneEnregistrer('Inconnue', '1 250,5'.replace(' ', ''), 'RGPH 2021', 2021); var lieu = fonTerritoireDensiteLieu(6.5, -3.0, 'inconnue'), couchePrime = fonTerritoireDensiteLieu(5.1, -4.0, 'Inconnue');
    var html = fonTerritoireDensitesHtml(); await fonTerritoireDensiteCommuneRetirer(Object.keys(fonTerritoireDensitesCommune())[0]);
    return { ko: ko, ok: ok, lieu: lieu, couchePrime: couchePrime.lieu, html: html, apres: Object.keys(fonTerritoireDensitesCommune()).length, log: (window.__L || []).join('|'), t: (window.__T || []).join('|') };
  });
  assert.deepEqual(r.ko, [false, false, false, false]); assert.equal(r.ok, true); assert.equal(r.lieu.valeur, 1250.5); assert.equal(r.lieu.lieu, 'commune'); assert.equal(r.couchePrime, 'couche');
  assert.match(r.html, /RGPH 2021/); assert.equal(r.apres, 0); assert.match(r.log, /FONCIER_DENSITE_COMMUNE Inconnue/); assert.match(r.log, /retrait/); assert.match(r.t, /source est obligatoire/);
});

test('une couche de densité n\'est ni contrôlée ni comptée comme couche de contrainte', async () => {
  const app = await ouvrirApp(); await prep(app.page);
  const r = await app.page.evaluate(() => ({ actives: fonTerritoireCouchesActives().map((c) => c.type), ct: fonTerritoireControle(DATA.parcelles[1]).croisements.map((x) => x.couche_nom) }));
  assert.deepEqual(r.actives, ['sduga']); assert.ok(!r.ct.includes('Densité RGPH'));
});

test('recherche de parcelles : critères combinés, inconnu jamais écarté, lotissabilité justifiée', async () => {
  const app = await ouvrirApp(); await prep(app.page);
  const r = await app.page.evaluate(() => {
    var tout = fonTerritoireParcellesRechercher({}), par = {}; tout.rows.forEach((x) => { par[x.ref] = x; });
    var dens = fonTerritoireParcellesRechercher({ densite_min: 2000 }).rows.map((x) => x.ref), densMax = fonTerritoireParcellesRechercher({ densite_max: 1000 }).rows.map((x) => [x.ref, x.notes.join('')]);
    return { n: tout.rows.length, ex: tout.examinees, etats: Object.keys(par).map((k) => [k, par[k].lotissable]), dense: par['P-DENSE'].densite && par['P-DENSE'].densite.valeur, libre: par['P-LIBRE'].raisons.join(' '), res: par['P-RESERVE'].raisons.join(' '), petite: par['P-PETITE'].raisons.join(' '), prog: par['P-PROGRAMME'].raisons.join(' '),
      dens: dens, densMax: densMax, surf: fonTerritoireParcellesRechercher({ surface_min: 20000 }).rows.map((x) => x.ref), libreSeul: fonTerritoireParcellesRechercher({ libre: true }).rows.map((x) => x.ref), lot: fonTerritoireParcellesRechercher({ lotissable: true }).rows.map((x) => x.ref),
      texte: fonTerritoireParcellesRechercher({ q: 'dense' }).rows.map((x) => x.ref), com: fonTerritoireParcellesRechercher({ commune: 'abobo' }).rows.map((x) => x.ref), prosp: fonTerritoireParcellesRechercher({ statut: 'prospection' }).rows.map((x) => x.ref), expo: fonTerritoireParcellesRechercher({ expo_max: 'aucun' }).rows.map((x) => x.ref) };
  });
  assert.equal(r.ex, 7, 'détenues : le prospect n\'est pas examiné'); assert.equal(r.n, 7); assert.equal(r.dense, 6000);
  const E = Object.fromEntries(r.etats); assert.equal(E['P-LIBRE'], 'lotissable'); assert.equal(E['P-RESERVE'], 'non'); assert.equal(E['P-PETITE'], 'non'); assert.equal(E['P-PROGRAMME'], 'non'); assert.equal(E['P-SANSCONTOUR'], 'a_verifier');
  assert.match(r.res, /Contrainte critique confirmée/); assert.match(r.petite, /trop petite/); assert.match(r.prog, /programme/); assert.match(r.libre, /Aucun obstacle/);
  assert.deepEqual(r.dens.includes('P-DENSE'), true); assert.equal(r.dens.includes('P-LIBRE'), false, '850 hab/km² < 2 000'); assert.ok(r.dens.includes('P-SANSDENSITE'), 'densité inconnue : conservée, signalée');
  assert.ok(r.densMax.some((x) => x[0] === 'P-SANSDENSITE' && /inconnue/.test(x[1]))); assert.equal(r.densMax.some((x) => x[0] === 'P-DENSE'), false);
  assert.ok(r.surf.includes('P-LIBRE') && !r.surf.includes('P-DENSE')); assert.equal(r.libreSeul.includes('P-PROGRAMME'), false); assert.equal(r.lot.includes('P-PETITE'), false); assert.ok(r.lot.includes('P-LIBRE'));
  assert.deepEqual(r.texte, ['P-DENSE']); assert.deepEqual(r.com, ['P-DENSE']); assert.deepEqual(r.prosp, ['P-PROSPECT']); assert.equal(r.expo.includes('P-RESERVE'), false);
});

test('lotir une parcelle : le simulateur reçoit sa surface, ses contraintes, sa densité environnante ; habitants attendus et alerte de densité', async () => {
  const app = await ouvrirApp(); await prep(app.page);
  const r = await app.page.evaluate(() => {
    var s = fonTerritoireSujetParcelle(DATA.parcelles[2]), libre = fonTerritoireSujetParcelle(DATA.parcelles[0]);
    fonTerritoireLotirParcelle('p1'); var dlg = !!document.getElementById('fon-ter-simu'), titre = document.getElementById('fon-ter-simu').innerHTML.slice(0, 120);
    document.getElementById('fon-sim-prix').value = 20000; document.getElementById('fon-sim-acq').value = 3000; fonTerritoireSimuCalculer(); var m = FON_TER.simu.resultat, html = document.getElementById('fon-sim-res').innerHTML;
    var petit = fonTerritoireSimuler(Object.assign({}, libre, { ha: 3 }), 'lotissement', { menage: 5 }), alerte = fonTerritoireSimuHtml(Object.assign({}, fonTerritoireSimuler({ zone_id: 'x', nom: 'X', ha: 3, interdit_pct: 0, pcts: {}, lat: 5.1, lng: -4.0 }, 'collectif', { menage: 40 })), { lat: 5.1, lng: -4.0 });
    document.getElementById('fon-sim-menage').value = 8; fonTerritoireSimuCalculer();
    return { s: [s.zone_id, s.nom, s.ha, s.interdit_pct > 0, s.commune], libreHa: libre.ha, dlg: dlg, titre: titre, hab: m.habitants, nbLots: m.nb_lots, menage: m.menage, dprog: m.densite_programme, html: html, hab8: FON_TER.simu.resultat.habitants, alerte: alerte };
  });
  assert.equal(r.s[0], 'parcelle:p3'); assert.equal(r.s[1], 'P-RESERVE'); assert.equal(r.s[2], 3); assert.equal(r.s[3], true, 'les contraintes de la parcelle sont reprises'); assert.equal(r.libreHa, 3);
  assert.equal(r.dlg, true); assert.match(r.titre, /P-LIBRE/); assert.equal(r.menage, 5); assert.equal(r.hab, r.nbLots * 5); assert.ok(r.dprog > 0); assert.match(r.html, /Population attendue/); assert.match(r.html, /Densité du programme/); assert.match(r.html, /Densité environnante/); assert.match(r.html, /850/);
  assert.equal(r.hab8, r.nbLots * 8); assert.match(r.alerte, /trois fois plus dense/);
});

test('recherche de secteurs : densité affichée, fourchette appliquée seulement si la densité est connue', async () => {
  const app = await ouvrirApp(); await prep(app.page);
  const r = await app.page.evaluate(async () => {
    DATA.couches_territoriales.push({ id: 'cs2', reference: 'C3', nom: 'Secteurs', type: 'sduga', statut: 'officiel', source: 'x', date_source: '2023-01-01', version: '1' });
    DATA.zones_territoriales.push({ id: 'zs', couche_id: 'cs2', nom: 'Secteur A', categorie: 'info', anneaux: [carreJs(5.100, -4.100, 0.005)], bbox: [5.1, -4.1, 5.105, -4.095], proprietes: {} }, { id: 'zs2', couche_id: 'cs2', nom: 'Secteur B', categorie: 'info', anneaux: [carreJs(6.5, -3.0, 0.005)], bbox: [6.5, -3.0, 6.505, -2.995], proprietes: {} });
    function carreJs(a, b, d) { return [[a, b], [a, b + d], [a + d, b + d], [a + d, b]]; }
    var base = { surface_min_ha: 1, surface_max_ha: 100, couches: ['cs2'], interdit_max_pct: 100 };
    var sans = await fonTerritoireRechercher(Object.assign({}, base)), bas = await fonTerritoireRechercher(Object.assign({}, base, { densite_max: 500 })), haut = await fonTerritoireRechercher(Object.assign({}, base, { densite_min: 500 }));
    var nom = (L) => L.map((x) => x.nom).sort().join(',');
    return { sans: nom(sans.retenus), basR: nom(bas.retenus), basE: nom(bas.ecartes), hautR: nom(haut.retenus), dA: sans.retenus.filter((x) => x.nom === 'Secteur A')[0].densite.valeur, dB: sans.retenus.filter((x) => x.nom === 'Secteur B')[0].densite, raisonB: bas.retenus.filter((x) => x.nom === 'Secteur B')[0].raisons.join(' '), raisonA: bas.ecartes.filter((x) => x.nom === 'Secteur A')[0].raisons.join(' ') };
  });
  assert.equal(r.sans, 'Secteur A,Secteur B'); assert.equal(r.dA, 850); assert.equal(r.dB, null); assert.equal(r.basR, 'Secteur B', 'densité inconnue : conservé'); assert.equal(r.basE, 'Secteur A'); assert.equal(r.hautR, 'Secteur A,Secteur B');
  assert.match(r.raisonB, /Densité de population inconnue/); assert.match(r.raisonA, /Écarté : densité 850 hab\/km² hors de la fourchette/);
});

test('préparation : la densité est un critère partiel (jamais bloquant) ; interface de recherche de parcelles', async () => {
  const app = await ouvrirApp(); await prep(app.page);
  const r = await app.page.evaluate(() => {
    var c = DATA.couches_territoriales, sans = fonTerritoirePreparation([], { n: 0, valeur: {} }, c.filter((x) => x.type !== 'population'), [], []).criteres.filter((x) => x.id === 'densite')[0], avec = fonTerritoirePreparation([], { n: 0, valeur: {} }, c, [], []).criteres.filter((x) => x.id === 'densite')[0];
    DATA.params.territoire_densites = { x: { nom: 'X', densite: 10, source: 's', annee: 2020 } }; var table = fonTerritoirePreparation([], { n: 0, valeur: {} }, c.filter((x) => x.type !== 'population'), [], []).criteres.filter((x) => x.id === 'densite')[0].etat; DATA.params.territoire_densites = {};
    fonTerritoireParcellesLancer(); var host = document.createElement('div'); host.id = 'fon-ter-recherche-zone'; document.body.appendChild(host); FON_TER.rech = null; FON_TER.parcRes = fonTerritoireParcellesRechercher({}); fonTerritoireRechercheMaj(); var h = host.innerHTML;
    return { sans: sans.etat, avec: avec.etat, table: table, h: h };
  });
  assert.equal(r.sans, 'partiel'); assert.equal(r.avec, 'ok'); assert.equal(r.table, 'ok');
  assert.match(r.h, /Recherche de parcelles/); assert.match(r.h, /Chercher des parcelles/); assert.match(r.h, /🏗 Lotir/); assert.match(r.h, /Lotissable/); assert.match(r.h, /Recherche de secteurs/); assert.match(r.h, /Densité min/);
});
