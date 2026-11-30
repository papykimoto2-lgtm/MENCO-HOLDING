/* Simulateur de programme sur un secteur retenu : bilan surfacique et financier, hypothèses visibles, jamais d'invention. */
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { ouvrirApp, fermerNavigateur } = require('./harness');
after(fermerNavigateur);

const R = { zone_id: 'z1', nom: 'Secteur A', ha: 10, interdit_pct: 10, pcts: { sous_condition: 20, alerte: 0, hydro: 0 }, parcelles: [], retenu: true };

test('lotissement : surfaces en cascade (brute → aménageable → cessible), lots, VRD, marge', async () => {
  const app = await ouvrirApp();
  const m = await app.page.evaluate((r) => fonTerritoireSimuler(r, 'lotissement', { acq: 1000 }), R);
  /* 100 000 m² − 10 000 (inconstructible) − 10 000 (20 % sous condition × 50 % non constructible) = 80 000 aménageable ; 40 % de ratios → 48 000 cessible */
  assert.equal(m.brute_m2, 100000); assert.equal(m.interdit_m2, 10000); assert.equal(m.sous_condition_exclu_m2, 10000); assert.equal(m.net_m2, 80000);
  assert.equal(m.voirie_m2, 20000); assert.equal(m.vert_m2, 8000); assert.equal(m.equip_m2, 4000); assert.equal(m.cessible_m2, 48000);
  assert.equal(m.nb_lots, 160); assert.equal(m.cout_vrd, 480000000); assert.equal(m.cout_acq, 100000000); assert.equal(m.recette, 720000000); assert.equal(m.marge, 140000000); assert.equal(m.taux_marge, 19.4);
});

test('programme collectif : surface de plancher et logements ; prix non renseigné = recette non calculée, jamais 0 inventé', async () => {
  const app = await ouvrirApp();
  const m = await app.page.evaluate((r) => fonTerritoireSimuler(r, 'collectif', { acq: 500 }), R);
  assert.equal(m.cessible_m2, 48000); assert.equal(m.surface_plancher_m2, 72000); assert.equal(m.nb_logements, 1028);
  assert.equal(m.recette, null); assert.equal(m.marge, null); assert.ok(m.alertes.some(a => /Prix de vente non renseigné/.test(a)));
  const m2 = await app.page.evaluate((r) => fonTerritoireSimuler(r, 'collectif', { acq: 500, prix: 300000 }), R);
  assert.equal(m2.recette, 300000 * 72000);
});

test('alertes : acquisition à 0, ratios à 100 %, équipements sans recette, secteur à surveiller', async () => {
  const app = await ouvrirApp();
  const r = await app.page.evaluate((b) => ({
    a: fonTerritoireSimuler(b, 'lotissement', {}).alertes, plein: fonTerritoireSimuler(b, 'lotissement', { voirie: 60, vert: 30, equip: 20 }), eq: fonTerritoireSimuler(b, 'equipements', { acq: 1 }),
    surv: fonTerritoireSimuler(Object.assign({}, b, { pcts: { sous_condition: 0, alerte: 30, hydro: 0 } }), 'lotissement', { acq: 1 }).alertes
  }), R);
  assert.ok(r.a.some(x => /acquisition à 0/.test(x))); assert.ok(r.a.some(x => /10 % du secteur est sous inconstructible/.test(x)));
  assert.equal(r.plein.cessible_m2, 0); assert.ok(r.plein.alertes.some(x => /100 %/.test(x))); assert.equal(r.eq.recette, 0); assert.ok(r.eq.alertes.some(x => /aucune recette/.test(x)));
  assert.ok(r.surv.some(x => /à surveiller/.test(x)));
});

test('sous-condition : la part constructible est une hypothèse modifiable ; l\'inconstructible ne l\'est pas', async () => {
  const app = await ouvrirApp();
  const r = await app.page.evaluate((b) => [fonTerritoireSimuler(b, 'lotissement', { sc_constructible: 100, acq: 1 }).net_m2, fonTerritoireSimuler(b, 'lotissement', { sc_constructible: 0, acq: 1 }).net_m2], R);
  assert.deepEqual(r, [90000, 70000]);
});

test('panneau : ouverture depuis un secteur retenu, recalcul à la saisie, avertissement affiché', async () => {
  const app = await ouvrirApp();
  const r = await app.page.evaluate(() => {
    FON_TER.rech = { retenus: [{ zone_id: 'z1', nom: 'Secteur A', ha: 10, interdit_pct: 0, pcts: { sous_condition: 0, alerte: 0, hydro: 0 }, parcelles: ['P1'], contraintes: [], raisons: [], lat: 5.3, lng: -4, couche: 'C', retenu: true, potentiel: null }], ecartes: [], candidats: 1, crit: {}, non_evaluable: false };
    DATA.parcelles = [{ id: 'p1', ref: 'P1', superficie: 1000, prix_acq: 5000000 }];
    fonTerritoireSimuOuvrir('z1'); var a = document.getElementById('fon-sim-res').textContent, acq = document.getElementById('fon-sim-acq').value;
    document.getElementById('fon-sim-type').value = 'industriel'; document.getElementById('fon-sim-type').dispatchEvent(new Event('change'));
    var b = document.getElementById('fon-sim-res').textContent;
    var li = document.getElementById('fon-sim-voirie'); li.value = '50'; li.dispatchEvent(new Event('input')); var c = FON_TER.simu.resultat;
    return { a: a, acq: acq, b: b, voirie: c.voirie_m2, html: fonTerritoireRechercheHtml() };
  });
  assert.match(r.a, /ne vaut ni permis de lotir/); assert.equal(r.acq, '5000', 'coût d\'acquisition préremplit depuis la parcelle MENCO du secteur'); assert.match(r.b, /Surface cessible/); assert.equal(r.voirie, 50000);
  assert.match(r.html, /Simuler/); assert.deepEqual(app.etat.erreursPage, []);
});
