/* Foncier — valeurs vénales par zone : barème, estimation d'une parcelle (quote-part), plus-value latente, import, fiche parcelle. Information uniquement : aucune écriture. */
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { ouvrirApp, fermerNavigateur } = require('../tests-compta/harness');
after(fermerNavigateur);

async function amorcer(page) {
  await page.evaluate(function () {
    DATA.valeurs_venales_fonciers = []; DATA.ecritures = [];
    DATA.parcelles = [
      { id: 'a', ref: 'PA', commune: 'Grand-Lahou', zone_venale: 'Centre', superficie: 1000, prix_acq: 5000000, cout_total: 5000000 },
      { id: 'b', ref: 'PB', commune: 'Grand-Lahou', zone_venale: 'Centre', superficie: 1000, prix_acq: 10000000, cout_total: 10000000, copropriete: { type: 'partenaire_lotissement', lots_total: 10, lots_promoteur: 5 } },
      { id: 'c', ref: 'PC', commune: 'Grand-Lahou', superficie: 500, prix_acq: 1000000, cout_total: 1000000 }
    ];
  });
}

test('estimation : dernière année publiée ≤ année demandée, accents et casse ignorés, jamais de zone devinée', async () => {
  const app = await ouvrirApp();
  try {
    await amorcer(app.page);
    const r = await app.page.evaluate(async function () {
      await fonVvEnregistrer({ commune: 'Grand-Lahou', zone: 'Centre', annee: 2024, valeur_m2: 8000 });
      await fonVvEnregistrer({ commune: 'GRAND-LAHOU', zone: 'centre', annee: 2026, valeur_m2: 12000, source: 'Arrêté test' });
      const dup = await fonVvEnregistrer({ commune: 'grand-lahou', zone: 'CENTRE', annee: 2026, valeur_m2: 1 });
      const v26 = fonVvParcelle(DATA.parcelles[0], 2026), v25 = fonVvParcelle(DATA.parcelles[0], 2025), v20 = fonVvParcelle(DATA.parcelles[0], 2020), sansZone = fonVvParcelle(DATA.parcelles[2], 2026);
      return { dup: dup.erreur, n: DATA.valeurs_venales_fonciers.length, v26: v26 && [v26.annee, v26.valeur, v26.ecart, v26.pct], v25: v25 && [v25.annee, v25.valeur], v20: v20, sansZone: sansZone };
    });
    assert.match(r.dup, /existe déjà/); assert.equal(r.n, 2);
    assert.deepEqual(r.v26, [2026, 12000000, 7000000, 140]); assert.deepEqual(r.v25, [2024, 8000000]);
    assert.equal(r.v20, null); assert.equal(r.sansZone, null);
  } finally { await app.fermer(); }
});

test('quote-part : parcelle en partenariat estimée sur la part du promoteur, signal sous le coût, aucune écriture', async () => {
  const app = await ouvrirApp();
  try {
    await amorcer(app.page);
    const r = await app.page.evaluate(async function () {
      await fonVvEnregistrer({ commune: 'Grand-Lahou', zone: 'Centre', annee: 2026, valeur_m2: 4000 });
      const b = fonVvParcelle(DATA.parcelles[1], 2026), a = fonVvParcelle(DATA.parcelles[0], 2026), etat = fonVvEtat(2026);
      return { b: [b.superficie, b.valeur, b.cout, b.sous_cout], a: [a.valeur, a.sous_cout], tot: [etat.total.nb, etat.total.sans, etat.total.cout, etat.total.valeur], ecr: DATA.ecritures.length };
    });
    assert.deepEqual(r.b, [500, 2000000, 5000000, true]); assert.deepEqual(r.a, [4000000, true]);
    assert.deepEqual(r.tot, [2, 1, 10000000, 6000000]); assert.equal(r.ecr, 0);
  } finally { await app.fermer(); }
});

test('import : tout ou rien, doublons du fichier refusés, mise à jour d\'une valeur existante', async () => {
  const app = await ouvrirApp();
  try {
    await amorcer(app.page);
    const r = await app.page.evaluate(async function () {
      const mauvais = await fonVvImporter('Commune;Zone;Année;Valeur;Source\nGrand-Lahou;Centre;2026;12000;Arrêté\nGrand-Lahou;Nord;abc;5000');
      const dbl = await fonVvImporter('Grand-Lahou;Centre;2026;1;x\ngrand-lahou;centre;2026;2;y');
      const ok = await fonVvImporter('Commune;Zone;Année;Valeur;Source\nGrand-Lahou;Centre;2026;12 000;Arrêté 2026\nGrand-Lahou;Nord;2026;5000,5;Arrêté 2026', 'défaut');
      const maj = await fonVvImporter('Grand-Lahou;Centre;2026;13000;Arrêté bis');
      return { mauvais: mauvais.erreurs.length, apresMauvais: 0, dbl: dbl.erreurs.length, ok: [ok.ajoutes, ok.maj, ok.erreurs.length], maj: [maj.ajoutes, maj.maj], n: DATA.valeurs_venales_fonciers.length, centre: fonVvTrouver('Grand-Lahou', 'Centre', 2026).valeur_m2, nord: fonVvTrouver('Grand-Lahou', 'Nord', 2026).valeur_m2 };
    });
    assert.equal(r.mauvais, 1); assert.equal(r.dbl, 1); assert.deepEqual(r.ok, [2, 0, 0]); assert.deepEqual(r.maj, [0, 1]);
    assert.equal(r.n, 2); assert.equal(r.centre, 13000); assert.equal(r.nord, 5000.5);
  } finally { await app.fermer(); }
});

test('validation : valeur, année, commune et zone obligatoires ; suppression', async () => {
  const app = await ouvrirApp();
  try {
    await amorcer(app.page);
    const r = await app.page.evaluate(async function () {
      const e = [await fonVvEnregistrer({ commune: '', zone: 'z', annee: 2026, valeur_m2: 1 }), await fonVvEnregistrer({ commune: 'c', zone: 'z', annee: 1800, valeur_m2: 1 }), await fonVvEnregistrer({ commune: 'c', zone: 'z', annee: 2026, valeur_m2: 0 })].map(function (x) { return !!x.erreur; });
      const ok = await fonVvEnregistrer({ commune: 'c', zone: 'z', annee: 2026, valeur_m2: 100 });
      await fonVvSupprimer(ok.rec.id);
      return { e: e, reste: fonVvListe().length };
    });
    assert.deepEqual(r.e, [true, true, true]); assert.equal(r.reste, 0);
  } finally { await app.fermer(); }
});

test('fiche parcelle : zone enregistrée, estimation affichée, « appliquer » renseigne la valeur estimée', async () => {
  const app = await ouvrirApp();
  try {
    await amorcer(app.page);
    const r = await app.page.evaluate(async function () {
      await fonVvEnregistrer({ commune: 'Grand-Lahou', zone: 'Centre', annee: 2026, valeur_m2: 12000 });
      openParcelle('a');
      const info1 = document.getElementById('parc-vv-info').textContent, zone = document.getElementById('parc-zone-venale').value;
      fonVvAppliquer();
      const val = document.getElementById('parc-valeur-actuelle').value;
      document.getElementById('parc-zone-venale').value = 'Inconnue'; fonVvFicheMaj();
      const info2 = document.getElementById('parc-vv-info').textContent;
      document.getElementById('parc-zone-venale').value = 'Centre';
      await saveParcelle();
      return { info1: info1, zone: zone, val: val, info2: info2, sauve: DATA.parcelles.filter(function (p) { return p.id === 'a'; })[0] };
    });
    assert.equal(r.zone, 'Centre'); assert.match(r.info1, /12[\s\u202f\u00a0]?000[\s\u202f\u00a0]?000/); assert.equal(r.val, '12000000'); assert.match(r.info2, /Aucune valeur vénale publiée/);
    assert.equal(r.sauve.zone_venale, 'Centre'); assert.equal(r.sauve.valeur_actuelle, 12000000);
  } finally { await app.fermer(); }
});

test('écran : barème et plus-values latentes affichés, aucune écriture comptable', async () => {
  const app = await ouvrirApp();
  try {
    await amorcer(app.page);
    const r = await app.page.evaluate(async function () {
      await fonVvEnregistrer({ commune: 'Grand-Lahou', zone: 'Centre', annee: 2026, valeur_m2: 12000, source: 'Arrêté test' });
      _fonVvAnnee = 2026; fonVvOuvrir();
      const t = document.getElementById('modal-vv').textContent;
      return { t: t, ecr: DATA.ecritures.length };
    });
    assert.match(r.r || r.t, /Arrêté test/); assert.match(r.t, /Plus-values latentes/); assert.match(r.t, /PA/); assert.match(r.t, /sans estimation/); assert.equal(r.ecr, 0);
  } finally { await app.fermer(); }
});
