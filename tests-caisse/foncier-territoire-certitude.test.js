/* Territoire : la CERTITUDE d'une alerte (confirmé / probable / signal à vérifier) est distincte de sa GRAVITÉ. */
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { ouvrirApp, fermerNavigateur } = require('./harness');
after(fermerNavigateur);

const carre = (lat, lng, d) => [[lat, lng], [lat, lng + d], [lat + d, lng + d], [lat + d, lng]];

async function preparer(page) {
  return page.evaluate((A) => {
    window.toast = function (m) { (window.__T = window.__T || []).push(m); }; window.logAction = function () {};
    var src = { source: 'Décret', date_source: '2023-01-01' };
    DATA.couches_territoriales = [Object.assign({ id: 'co', reference: 'C1', nom: 'Forêts classées', type: 'protegee', version: '1', statut: 'officiel' }, src), Object.assign({ id: 'ci', reference: 'C2', nom: 'SDUGA', type: 'sduga', version: '1', statut: 'indicatif' }, src),
      Object.assign({ id: 'cp', reference: 'C3', nom: 'Projet routier', type: 'infrastructure', version: '1', statut: 'projet' }, src)];
    var z = function (id, c, nom, cat, rg) { return { id: id, couche_id: c, nom: nom, categorie: cat, anneaux: [rg], bbox: [5.0, -4.2, 5.6, -3.6] }; };
    DATA.zones_territoriales = [z('z1', 'co', 'Forêt A', 'interdit', A.big), z('z2', 'ci', 'Zone B', 'sous_condition', A.big), z('z3', 'cp', 'Emprise route', 'interdit', A.big)];
    DATA.parcelles = [{ id: 'p1', ref: 'P-CONF', statut: 'acquis', geo_polygon: A.p1 }, { id: 'p2', ref: 'P-MARGE', statut: 'acquis', geo_polygon: A.p2 }, { id: 'p3', ref: 'P-DATUM', statut: 'acquis', bornes: A.bornes, utm_zone: 30 }];
    DATA.programmes = []; DATA.dossiers_fonciers = []; DATA.audits_fonciers = [];
    return true;
  }, { big: carre(5.300, -4.000, 0.01), p1: carre(5.302, -3.998, 0.001), p2: carre(5.3099, -3.9999, 0.0002), bornes: [{ nom: 'B1', x: 427100, y: 577900 }, { nom: 'B2', x: 427200, y: 577900 }, { nom: 'B3', x: 427200, y: 578000 }, { nom: 'B4', x: 427100, y: 578000 }] });
}

test('règle pure : statut de la couche, puis chaque doute descend la certitude d\'un cran (plancher : signal)', async () => {
  const app = await ouvrirApp();
  const r = await app.page.evaluate(() => {
    var f = function (statut, ctx, x, dec) { var c = { id: 'c', statut: statut }; if (dec) c.decalage = { dx: 10, dy: 0, rot: 0, ancre: [5, -4] }; return fonTerritoireFiabilite(c, ctx || {}, x || { pct: 50 }); };
    return { off: f('officiel').niveau, ind: f('indicatif').niveau, proj: f('projet').niveau, inconnu: f('obsolete').niveau, datum: f('officiel', { datum_a_confirmer: true }).niveau, dec: f('officiel', {}, null, true).niveau,
      marge: f('officiel', {}, { pct: 1 }).niveau, cumul: f('officiel', { datum_a_confirmer: true }, { pct: 1 }, true).niveau, indDatum: f('indicatif', { datum_a_confirmer: true }).niveau, raisons: f('officiel', { datum_a_confirmer: true }, { pct: 1 }).raisons };
  });
  assert.deepEqual([r.off, r.ind, r.proj, r.inconnu], ['confirme', 'probable', 'signal', 'signal']);
  assert.deepEqual([r.datum, r.dec, r.marge], ['probable', 'probable', 'probable']); assert.equal(r.cumul, 'signal'); assert.equal(r.indDatum, 'signal');
  assert.equal(r.raisons.length, 3); assert.match(r.raisons[0], /officielle/); assert.match(r.raisons.join(' '), /470 m/); assert.match(r.raisons.join(' '), /marginal/);
});

test('contrôle : chaque croisement porte sa certitude ; la synthèse suit les alertes de gravité maximale', async () => {
  const app = await ouvrirApp(); await preparer(app.page);
  const r = await app.page.evaluate(() => {
    var ct = fonTerritoireControle(DATA.parcelles[0]), par = {}; ct.croisements.forEach(function (x) { par[x.zone_nom] = [x.niveau, x.fiabilite]; });
    /* désactiver la couche officielle : la seule alerte critique restante vient d'un projet routier → signal */
    DATA.couches_territoriales[0].actif = false; var ct2 = fonTerritoireControle(DATA.parcelles[0]);
    return { par: par, synth: ct.fiabilite, synth2: ct2.fiabilite, niveau2: fonTerritoireNiveauMax(ct2) };
  });
  assert.deepEqual(r.par['Forêt A'], ['critique', 'confirme']); assert.deepEqual(r.par['Emprise route'], ['critique', 'signal']); assert.deepEqual(r.par['Zone B'], ['majeur', 'probable']);
  assert.equal(r.synth, 'confirme', 'une alerte critique confirmée suffit à agir'); assert.equal(r.niveau2, 'critique'); assert.equal(r.synth2, 'signal', 'seule une alerte critique non opposable : à vérifier, pas à bloquer');
});

test('parcelle dont le système géodésique est à confirmer : toutes les certitudes descendent d\'un cran', async () => {
  const app = await ouvrirApp(); await preparer(app.page);
  const r = await app.page.evaluate(() => {
    DATA.zones_territoriales.forEach(function (z) { z.anneaux = [[[5.2, -4.0], [5.2, -3.0], [5.9, -3.0], [5.9, -4.0]].map(function (q) { return q; })]; });   /* zones englobant la parcelle de bornes (≈ 5,22 / −4,0x) */
    var p = DATA.parcelles[2], ct = fonTerritoireControle(p);
    return { datum: ct.datum_a_confirmer, n: ct.croisements.length, par: ct.croisements.map(function (x) { return [x.couche_nom, x.fiabilite]; }) };
  });
  assert.equal(r.datum, true); if (r.n) assert.ok(r.par.every(function (x) { return x[1] !== 'confirme'; }), 'jamais « confirmé » tant que le calage est incertain');
});

test('affichage : badge, panneau, rapport imprimé et alerte à l\'enregistrement parlent de certitude', async () => {
  const app = await ouvrirApp(); await preparer(app.page);
  const r = await app.page.evaluate(() => {
    var p = DATA.parcelles[0], ct = fonTerritoireControle(p); FON_TER_BADGE.cache = {};
    var b = fonTerritoireBadgeCalculer(p), badge = fonTerritoireBadgeDe(p, b), resume = fonTerritoireResumeHtml(ct), rapport = fonTerritoireCroisementsTableHtml(ct), al = fonTerritoireAlerteParcelle(p);
    return { fiab: b.fiabilite, badge: badge, resume: resume, rapport: rapport, toast: (window.__T || []).join(' | ') };
  });
  assert.equal(r.fiab, 'confirme'); assert.match(r.badge, /Certitude : Confirmé/); assert.match(r.resume, /Confirmé/); assert.match(r.resume, /Probable/); assert.match(r.rapport, /<th>Certitude<\/th>/); assert.match(r.rapport, /Couche officielle \(opposable\)/);
  assert.match(r.toast, /certitude : confirmé/);
});

test('tableau de bord : parcelles exposées ventilées en confirmées, probables et signaux', async () => {
  const app = await ouvrirApp(); await preparer(app.page);
  const r = await app.page.evaluate(() => {
    var T = fonTerritoireTableauAgreger(_sigParcellesActives().map(fonTerritoireTableauLigne)), h = fonTerritoireTableauHtml(T);
    return { fiab: T.fiab, approf: T.approfondir.map(function (l) { return [l.ref, l.niveau, l.fiab]; }), h: h };
  });
  assert.equal(r.fiab.confirme + r.fiab.probable + r.fiab.signal, r.approf.length); assert.ok(r.fiab.confirme >= 1);
  assert.match(r.h, /confirmée\(s\)/); assert.match(r.h, /probable\(s\)/); assert.match(r.h, /<th>Certitude<\/th>/);
});

test('veille : une parcelle devenue exposée est signalée avec la certitude de la couche qui la touche', async () => {
  const app = await ouvrirApp();
  const r = await app.page.evaluate(() => {
    var a = { x: { ref: 'X', niveau: 'aucun', fiab: '', pct: 0 } }, b = { x: { ref: 'X', niveau: 'critique', fiab: 'probable', pct: 40, zone: 'Z', couche: 'SDUGA' } };
    var imp = fonTerritoireImpact(a, b); return { f: imp.aggravees[0].fiab, html: fonTerritoireJournalHtml({ journal_veille: [{ le: '2026-11-30T10:00:00Z', par: 'A', cause: 'test', version: '1', source: 's', lecture: [], impact: imp }] }) };
  });
  assert.equal(r.f, 'probable'); assert.match(r.html, /probable/);
});
