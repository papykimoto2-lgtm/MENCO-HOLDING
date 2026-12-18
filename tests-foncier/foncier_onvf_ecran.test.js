/* Écran ONVF : contrôles de saisie, transitions proposées, appels serveur (réseau simulé), rendu sans injection HTML. */
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { ouvrirApp, fermerNavigateur } = require('../tests-compta/harness');
after(fermerNavigateur);

test('saisie : barème, observation (prix/m² calculé, date, bornes) et paramètre contrôlés comme au serveur', async () => {
  const app = await ouvrirApp();
  try {
    const r = await app.page.evaluate(function () {
      const ref = { code_zone: 'Z1', nom_zone: 'Centre', nature_zone: 'urbaine', commune: 'Grand-Lahou', valeur_dgi_m2: '25 000', source: 'DGI', version_source: '2024-09-23', date_source: '2024-09-23', date_debut: '2024-09-23' };
      const ok = fonOnvfConstruireRef(ref, 'a_verifier');
      const sansSource = fonOnvfConstruireRef(Object.assign({}, ref, { source: '' }), 'a_verifier');
      const brouillon = fonOnvfConstruireRef(Object.assign({}, ref, { source: '' }), 'brouillon');
      const mauvais = fonOnvfConstruireRef({ code_zone: '', nom_zone: '', nature_zone: 'lune', commune: '', valeur_dgi_m2: '0', date_debut: '2025-01-02', date_fin: '2025-01-01' }, 'brouillon');
      const o = fonOnvfConstruireObs({ code_zone: 'Z1', surface_m2: '400', prix_total_fcfa: '10000000', date_observation: '2026-01-15' });
      const futur = fonOnvfConstruireObs({ code_zone: 'Z1', surface_m2: '400', prix_total_fcfa: '10000000', date_observation: '2999-01-01' });
      const bornes = fonOnvfConstruireObs({ code_zone: 'Z1', surface_m2: '0', prix_total_fcfa: '-5', date_observation: '2026-01-15' });
      const p = fonOnvfConstruireParam({ min_observations: '5', periode_mois: '24', ecart_max_pct: '15', repli_max_niveau: '1', date_effet: '2026-12-01', motif: 'm', reference_decision: 'PV-1' });
      const pm = fonOnvfConstruireParam({ min_observations: '2', periode_mois: '3', ecart_max_pct: '2', repli_max_niveau: '4', date_effet: '', motif: '', reference_decision: '' });
      return { ok: ok.erreurs, okData: [ok.data.valeur_dgi_m2, ok.data.statut, ok.data.unite], sansSource: sansSource.erreurs.length, brouillon: brouillon.erreurs, mauvais: mauvais.erreurs.length,
        o: [o.erreurs, o.data.prix_m2_fcfa, o.data.statut_verification], futur: futur.erreurs, bornes: bornes.erreurs.length, p: [p.erreurs, p.data.min_observations, p.data.repli_max_niveau], pm: pm.erreurs.length };
    });
    assert.deepEqual(r.ok, []); assert.deepEqual(r.okData, [25000, 'a_verifier', 'm2']);
    assert.ok(r.sansSource >= 1); assert.deepEqual(r.brouillon, []); assert.ok(r.mauvais >= 5);
    assert.deepEqual(r.o, [[], 25000, 'a_verifier']); assert.match(r.futur.join(' '), /futur/); assert.ok(r.bornes >= 2);
    assert.deepEqual(r.p, [[], 5, 1]); assert.ok(r.pm >= 6);
  } finally { await app.fermer(); }
});

test('transitions proposées : conformes au serveur, figées au-delà de « vérifié »', async () => {
  const app = await ouvrirApp();
  try {
    const r = await app.page.evaluate(function () {
      const to = function (l) { return l.map(function (a) { return a.to; }).join(','); };
      return { ref: ['brouillon', 'a_verifier', 'verifie', 'publie', 'expire'].map(function (s) { return to(fonOnvfActionsRef(s)); }), obs: ['a_verifier', 'verifie', 'rejete'].map(function (s) { return to(fonOnvfActionsObs(s)); }),
        mod: ['brouillon', 'a_verifier', 'verifie', 'publie'].map(fonOnvfModifiable), sup: ['brouillon', 'a_verifier', 'verifie', 'rejete'].map(fonOnvfSupprimable), motif: fonOnvfActionsRef('publie')[0].motif };
    });
    assert.deepEqual(r.ref, ['a_verifier', 'verifie,brouillon', 'publie,expire', 'expire', '']);
    assert.deepEqual(r.obs, ['verifie,rejete', 'rejete', '']);
    assert.deepEqual(r.mod, [true, true, false, false]); assert.deepEqual(r.sup, [true, true, false, false]); assert.equal(r.motif, 'motif_expiration');
  } finally { await app.fermer(); }
});

test('appels serveur : méthodes, cibles, fiche complète renvoyée, erreurs lisibles', async () => {
  const app = await ouvrirApp();
  try {
    const r = await app.page.evaluate(async function () {
      SB.url = 'https://x.test'; SB.key = 'anon'; window.sbAuth = function () { return 'jwt'; };
      const appels = []; let reponse = { status: 200, corps: [] };
      window.fetch = function (u, o) { appels.push({ u: u, m: o.method, b: o.body ? JSON.parse(o.body) : null, h: o.headers }); return Promise.resolve({ status: reponse.status, ok: reponse.status < 300, json: function () { return Promise.resolve(reponse.corps); } }); };
      const err = async function (st, corps) { reponse = { status: st, corps: corps }; try { await fonOnvfListe('ref'); return 'aucune'; } catch (e) { return e.message; } };
      reponse = { status: 200, corps: [] };
      await fonOnvfListe('obs'); await fonOnvfCreer('par', { code: 'seuil_comparables' });
      await fonOnvfMaj('ref', { id: 'R1', data: { statut: 'verifie', saisi_par: 'u1', valeur_dgi_m2: 25000 } }, { statut: 'publie' });
      await fonOnvfSupprimer('obs', 'a/b'); await fonOnvfEstimer('Z1', 400);
      return { appels: appels.map(function (a) { return [a.m, a.u.replace('https://x.test/rest/v1/', ''), a.b]; }), auth: appels[0].h.Authorization, prefer: appels[1].h.Prefer,
        e404: await err(404, {}), e401: await err(401, {}), e403: await err(403, { message: 'new row violates row-level security policy' }), emetier: await err(400, { message: 'Le validateur doit être différent du saisisseur' }), e500: await err(500, null) };
    });
    assert.equal(r.appels[0][0], 'GET'); assert.match(r.appels[0][1], /^pi_observations_marche_foncier\?select=id,data,updated_at&order=updated_at\.desc&limit=300$/);
    assert.equal(r.appels[1][0], 'POST'); assert.equal(r.appels[1][1], 'pi_parametres_onvf'); assert.equal(r.appels[1][2].data.code, 'seuil_comparables'); assert.ok(r.appels[1][2].id);
    assert.deepEqual(r.appels[2], ['PATCH', 'pi_referentiel_valeurs_foncieres?id=eq.R1', { data: { statut: 'publie', saisi_par: 'u1', valeur_dgi_m2: 25000 } }]);
    assert.deepEqual(r.appels[3].slice(0, 2), ['DELETE', 'pi_observations_marche_foncier?id=eq.a%2Fb']);
    assert.deepEqual(r.appels[4], ['POST', 'rpc/fc_valeur_fonciere_zone', { p_code_zone: 'Z1', p_surface_m2: 400 }]);
    assert.equal(r.auth, 'Bearer jwt'); assert.equal(r.prefer, 'return=representation');
    assert.match(r.e404, /Tables ONVF absentes/); assert.match(r.e401, /Session du personnel/); assert.match(r.e403, /n'a pas ce droit/);
    assert.equal(r.emetier, 'Le validateur doit être différent du saisisseur'); assert.match(r.e500, /indisponible \(500\)/);
  } finally { await app.fermer(); }
});

test('écran : bouton dans Foncier, onglets, boutons selon statut, aucune injection HTML', async () => {
  const app = await ouvrirApp();
  try {
    const r = await app.page.evaluate(async function () {
      SB.url = 'https://x.test'; SB.key = 'anon'; window.sbAuth = function () { return 'jwt'; };
      const tables = {
        pi_referentiel_valeurs_foncieres: [{ id: 'R1', data: { code_zone: 'Z1', nom_zone: '<img src=x onerror="window.__xss=1">', commune: 'GL', valeur_dgi_m2: 25000, statut: 'publie', version_source: 'V1', saisi_par: 'u1' } }, { id: 'R2', data: { code_zone: 'Z2', nom_zone: 'B', commune: 'GL', valeur_dgi_m2: 1000, statut: 'a_verifier' } }],
        pi_observations_marche_foncier: [{ id: 'O1', data: { code_zone: 'Z1', nature_observation: 'transaction_actee', surface_m2: 400, prix_m2_fcfa: 25000, date_observation: '2026-01-01', statut_verification: 'verifie' } }],
        pi_parametres_onvf: [{ id: 'P1', data: { version: 1, min_observations: 3, periode_mois: 24, date_effet: '2000-01-01', motif: 'prov', reference_decision: 'provisoire' } }, { id: 'P2', data: { version: 2, min_observations: 5, periode_mois: 24, ecart_max_pct: 15, repli_max_niveau: 1, date_effet: '2026-12-01', motif: 'comité', reference_decision: 'PV-1' } }] };
      window.fetch = function (u) { const t = Object.keys(tables).filter(function (k) { return u.indexOf(k) >= 0; })[0]; return Promise.resolve({ status: 200, ok: true, json: function () { return Promise.resolve(t ? tables[t] : { statut: 'donnees_insuffisantes', avertissement: 'x', echantillon_transactions: 0 }); } }); };
      const bouton = !!Array.from(document.querySelectorAll('button')).filter(function (b) { return /fonOnvfEcranOuvrir/.test(b.getAttribute('onclick') || ''); })[0];
      fonOnvfEcranOuvrir(); await new Promise(function (r) { setTimeout(r, 300); });
      const m = document.getElementById('modal-onvf-ecran'), txt = function () { return m.innerText; };
      const boutons = function () { return Array.from(m.querySelectorAll('tbody button')).map(function (b) { return b.title || b.innerText.trim(); }); };
      const ref = { txt: txt(), boutons: boutons() };
      fonOnvfOnglet('obs'); const obs = { txt: txt(), boutons: boutons() };
      fonOnvfOnglet('par'); const par = txt();
      fonOnvfOnglet('est'); document.getElementById('onvf-e-code').value = 'Z9'; document.getElementById('onvf-e-surf').value = '100'; await fonOnvfEstimerUI(); const est = txt();
      return { bouton: bouton, xss: window.__xss || 0, imgInjectee: !!m.querySelector('img'), ref: ref, obs: obs, par: par, est: est };
    });
    assert.equal(r.bouton, true); assert.equal(r.xss, 0); assert.equal(r.imgInjectee, false);
    assert.match(r.ref.txt, /Publié/); assert.match(r.ref.txt, /À vérifier/);
    assert.deepEqual(r.ref.boutons, ['Expirer', 'Vérifier', 'Renvoyer en brouillon', 'Modifier', 'Supprimer']);
    assert.deepEqual(r.obs.boutons, ['Contester (rejeter)']);
    assert.match(r.par, /v2 \(en vigueur\)/); assert.match(r.par, /PV-1/); assert.match(r.par, /±15 %/);
    assert.match(r.est, /Données insuffisantes/);
  } finally { await app.fermer(); }
});

test('import CSV : analyse sans écriture, doublons écartés, import toujours en brouillon, modèle vide', async () => {
  const app = await ouvrirApp();
  try {
    const r = await app.page.evaluate(async function () {
      const csv = '\ufeffcode;zone;nature;commune;valeur;acte;version;date_source;debut\r\n'
        + 'Z1;"Centre; ville";urbaine;Grand-Lahou;"25 000";DGI;2024-09-23;2024-09-23;2025-01-01\r\n'
        + 'Z2;Port;urbaine;Grand-Lahou;12000;DGI;2024-09-23;2024-09-23;2025-01-01\r\n'
        + 'Z1;Centre bis;urbaine;Grand-Lahou;26000;DGI;2024-09-23;2024-09-23;2025-01-01\r\n'
        + 'Z3;Gare;lune;Grand-Lahou;0;DGI;2024-09-23;2024-09-23;2025-01-01\r\n'
        + 'Z4;Nord;urbaine;Dabou;9000;DGI;2024-09-23;2024-09-23;2025-01-01\r\n';
      const p = fonOnvfParserCsv(csv);
      const existants = [{ data: { code_zone: 'Z4', date_debut: '2025-01-01', version_source: '2024-09-23' } }];
      const A = fonOnvfAnalyserImport(p.lignes, existants);
      const appels = []; const orig = fonOnvfCreer; window.fonOnvfCreer = function (c, d) { appels.push([c, d]); return Promise.resolve([{}]); };
      const imp = await fonOnvfImporterRef(A); window.fonOnvfCreer = orig;
      return { n: p.lignes.length, zone0: p.lignes[0].nom_zone, val0: p.lignes[0].valeur_dgi_m2,
        etats: A.map(function (a) { return a.erreurs.length ? 'invalide' : (a.doublon || 'valide'); }), imp: imp.importees, statuts: appels.map(function (x) { return x[1].statut + ':' + x[1].code_zone; }),
        sansCol: fonOnvfParserCsv('a;b\r\n1;2').erreur, vide: fonOnvfParserCsv('').erreur, modele: fonOnvfModeleCsv().replace('\ufeff', '').trim().split(';').length,
        tab: fonOnvfParserCsv('code_zone\tvaleur_dgi_m2\r\nZ9\t100').lignes[0].code_zone };
    });
    assert.equal(r.n, 5); assert.equal(r.zone0, 'Centre; ville'); assert.equal(r.val0, '25 000');
    assert.deepEqual(r.etats, ['valide', 'valide', 'répété dans le fichier', 'invalide', 'déjà au référentiel']);
    assert.equal(r.imp, 2); assert.deepEqual(r.statuts, ['brouillon:Z1', 'brouillon:Z2']);
    assert.match(r.sansCol, /Colonnes obligatoires/); assert.match(r.vide, /vide/); assert.equal(r.modele, 16); assert.equal(r.tab, 'Z9');
  } finally { await app.fermer(); }
});

test('tableau de bord : un appel serveur, tuiles, alertes, zones, aucune injection, erreurs lisibles', async () => {
  const app = await ouvrirApp();
  try {
    const r = await app.page.evaluate(async function () {
      SB.url = 'https://x.test'; SB.key = 'anon'; window.sbAuth = function () { return 'jwt'; };
      const T = { genere_le: '2026-12-18T10:00:00Z', referentiel: { total: 4, par_statut: { publie: 2 }, zones_publiees: 2, communes_publiees: 2, publies: 2, expirent_90j: 1, perimes: 1, en_attente_publication: 1, en_attente_verification: 1 },
        observations: { total: 6, par_statut: {}, transactions_retenues: 4, verifiees_trop_anciennes: 1, a_verifier: 1, periode_mois: 24 },
        parametres: { version: 1, min_observations: 3, periode_mois: 24, ecart_max_pct: null, repli_max_niveau: 0, reference_decision: 'provisoire' },
        zones_resume: { total: 2, pretes: 1, partielles: 1, sans_comparables: 0, sans_donnees: 1, seuil: 3, tronque: false },
        zones: [{ code_zone: 'ZE', nom_zone: '<img src=x onerror="window.__xss=1">', commune: 'Dabou', comparables: 1, manque: 2, reference_dgi: false, etat: 'partiel' }, { code_zone: 'ZA', nom_zone: 'Centre', commune: 'Grand-Lahou', comparables: 3, manque: 0, reference_dgi: true, etat: 'pret' }],
        alertes: [{ code: 'seuil_provisoire', niveau: 'info', n: 1, message: 'Seuil de comparables provisoire' }, { code: 'bareme_perime', niveau: 'critique', n: 1, message: 'Barème périmé' }] };
      const appels = []; let mode = 'ok';
      window.fetch = function (u, o) { appels.push(u); if (/onvf_tableau_de_bord/.test(u)) return Promise.resolve(mode === '404' ? { status: 404, ok: false, json: function () { return Promise.resolve({}); } } : { status: 200, ok: true, json: function () { return Promise.resolve(mode === 'refus' ? { erreur: 'acces_personnel_requis' } : T); } });
        return Promise.resolve({ status: 200, ok: true, json: function () { return Promise.resolve([]); } }); };
      fonOnvfEcranOuvrir(); await new Promise(function (r) { setTimeout(r, 200); });
      const m = document.getElementById('modal-onvf-ecran'); appels.length = 0;
      fonOnvfOnglet('tdb'); await new Promise(function (r) { setTimeout(r, 200); });
      const ok = { txt: m.innerText, nb: appels.filter(function (u) { return /onvf_tableau_de_bord/.test(u); }).length, img: !!m.querySelector('img'), ordre: m.innerText.indexOf('Barème périmé') < m.innerText.indexOf('Seuil de comparables provisoire') };
      mode = '404'; fonOnvfOnglet('tdb'); await new Promise(function (r) { setTimeout(r, 200); }); const e404 = m.innerText;
      mode = 'refus'; fonOnvfOnglet('tdb'); await new Promise(function (r) { setTimeout(r, 200); }); const eRefus = m.innerText;
      return { ok: ok, e404: e404, eRefus: eRefus, xss: window.__xss || 0, onglet: /Tableau de bord/.test(m.innerText) };
    });
    assert.equal(r.xss, 0); assert.equal(r.ok.img, false); assert.equal(r.ok.nb, 1); assert.equal(r.onglet, true);
    assert.match(r.ok.txt, /barèmes publiés/); assert.match(r.ok.txt, /1 \/ 2/); assert.match(r.ok.txt, /Partielle/); assert.match(r.ok.txt, /Prête/); assert.match(r.ok.txt, /décision : provisoire/);
    assert.equal(r.ok.ordre, true);
    assert.match(r.e404, /observatoire_tableau_bord\.sql/); assert.match(r.eRefus, /Droit de lecture foncier requis/);
  } finally { await app.fermer(); }
});
