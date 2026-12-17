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

test('import : tout ou rien, doublons du fichier refusés, nouvelle version d\'une valeur existante', async () => {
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
    assert.equal(r.n, 3); assert.equal(r.centre, 13000); assert.equal(r.nord, 5000.5);
  } finally { await app.fermer(); }
});

test('validation : valeur, année, commune et zone obligatoires ; annulation sans suppression', async () => {
  const app = await ouvrirApp();
  try {
    await amorcer(app.page);
    const r = await app.page.evaluate(async function () {
      const e = [await fonVvEnregistrer({ commune: '', zone: 'z', annee: 2026, valeur_m2: 1 }), await fonVvEnregistrer({ commune: 'c', zone: 'z', annee: 1800, valeur_m2: 1 }), await fonVvEnregistrer({ commune: 'c', zone: 'z', annee: 2026, valeur_m2: 0 })].map(function (x) { return !!x.erreur; });
      const ok = await fonVvEnregistrer({ commune: 'c', zone: 'z', annee: 2026, valeur_m2: 100, source: 'Arrêté' });
      const an = await fonVvAnnuler(ok.rec.id, 'Erreur de saisie');
      return { e: e, reste: fonVvActives().length, histo: fonVvListe().length, statut: ok.rec.statut };
    });
    assert.deepEqual(r.e, [true, true, true]); assert.equal(r.reste, 0); assert.equal(r.histo, 1); assert.equal(r.statut, 'annule');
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

test('versionnement : motif obligatoire, ancienne version conservée, estimation sur la version en vigueur, annulation rétablit', async () => {
  const app = await ouvrirApp();
  try {
    await amorcer(app.page);
    const r = await app.page.evaluate(async function () {
      const b = { commune: 'Grand-Lahou', zone: 'Centre', annee: 2026, source: 'Arrêté 1' };
      const v1 = await fonVvEnregistrer(Object.assign({ valeur_m2: 12000 }, b));
      const sansMotif = await fonVvEnregistrer(Object.assign({ valeur_m2: 14000 }, b));
      const ident = await fonVvEnregistrer(Object.assign({ valeur_m2: 12000, motif: 'x' }, b));
      const v2 = await fonVvEnregistrer(Object.assign({ valeur_m2: 14000, source: 'Arrêté 2', motif: 'Correction de l\'arrêté', date_effet: '2026-03-01' }, { commune: b.commune, zone: b.zone, annee: b.annee }));
      const apres = { m2: fonVvTrouver('Grand-Lahou', 'Centre', 2026).valeur_m2, v: fonVvTrouver('Grand-Lahou', 'Centre', 2026).version, n: fonVvListe().length, ancien: [v1.rec.statut, v1.rec.remplace_par === v2.rec.id], actives: fonVvActives().length };
      const sansMotifAn = await fonVvAnnuler(v2.rec.id, ' ');
      const an = await fonVvAnnuler(v2.rec.id, 'Acte abrogé');
      const retour = { m2: fonVvTrouver('Grand-Lahou', 'Centre', 2026).valeur_m2, v1: v1.rec.statut, v2: v2.rec.statut, sansRemplace: v1.rec.remplace_par === undefined };
      const nonVig = await fonVvAnnuler(v2.rec.id, 'bis');
      return { sansMotif: !!sansMotif.erreur, ident: ident.erreur, ver: [v1.version, v2.version], date: v2.rec.date_effet, apres: apres, sansMotifAn: sansMotifAn.erreur, an: an.ok, retablie: an.retablie === v1.rec.id, retour: retour, nonVig: nonVig.erreur };
    });
    assert.equal(r.sansMotif, true); assert.match(r.ident, /Identique/); assert.deepEqual(r.ver, [1, 2]); assert.equal(r.date, '2026-03-01');
    assert.deepEqual(r.apres, { m2: 14000, v: 2, n: 2, ancien: ['remplace', true], actives: 1 });
    assert.match(r.sansMotifAn, /Motif/); assert.equal(r.an, true); assert.equal(r.retablie, true);
    assert.deepEqual(r.retour, { m2: 12000, v1: 'en_vigueur', v2: 'annule', sansRemplace: true }); assert.match(r.nonVig, /en vigueur/);
  } finally { await app.fermer(); }
});

test('versionnement : lignes anciennes sans version = version 1 en vigueur ; import sans acte refusé par l\'écran', async () => {
  const app = await ouvrirApp();
  try {
    await amorcer(app.page);
    const r = await app.page.evaluate(async function () {
      DATA.valeurs_venales_fonciers = [{ id: 'o1', commune: 'Dabou', zone: 'Nord', annee: 2025, valeur_m2: 5000 }];
      const t = fonVvTrouver('Dabou', 'Nord', 2026), n = await fonVvEnregistrer({ commune: 'Dabou', zone: 'Nord', annee: 2025, valeur_m2: 6000, source: 'Arrêté', motif: 'Mise à jour' });
      fonVvOuvrir(); document.getElementById('vv-import').value = 'Dabou;Nord;2026;7000';
      const avant = DATA.valeurs_venales_fonciers.length; await fonVvImportUI();
      return { t: t.valeur_m2, version: n.version, ancien: DATA.valeurs_venales_fonciers[0].statut, avant: avant, apres: DATA.valeurs_venales_fonciers.length, html: document.getElementById('modal-vv').textContent };
    });
    assert.equal(r.t, 5000); assert.equal(r.version, 2); assert.equal(r.ancien, 'remplace'); assert.equal(r.apres, r.avant); assert.match(r.html, /sans acte/); assert.match(r.html, /v2/);
  } finally { await app.fermer(); }
});

test('dépréciation : l\'écriture garde la version et l\'acte du barème utilisé', async () => {
  const app = await ouvrirApp();
  try {
    await amorcer(app.page);
    const r = await app.page.evaluate(async function () {
      DATA.params.comptes_defaut = Object.assign({}, DATA.params.comptes_defaut, { terrain_contrepartie: '401', parcelle_immo: '221', deprec_terrain_immo: '2921', deprec_dotation: '6913', deprec_reprise: '7913' });
      DATA.ecritures = []; DATA.divisions = []; DATA.programmes = [];
      DATA.parcelles = [{ id: 'pc1', ref: 'P1', commune: 'Grand-Lahou', zone_venale: 'Centre', superficie: 10000, prix_acq: 10000000, traitement_compta: 'immobilisation', date_acquisition: '2025-03-10' }];
      await comptabiliserAcquisitionParcelle(DATA.parcelles[0]);
      await fonVvEnregistrer({ commune: 'Grand-Lahou', zone: 'Centre', annee: 2025, valeur_m2: 900, source: 'Arrêté A' });
      const v2 = await fonVvEnregistrer({ commune: 'Grand-Lahou', zone: 'Centre', annee: 2025, valeur_m2: 800, source: 'Arrêté B', motif: 'Rectificatif' });
      await fonDepComptabiliser(DATA.parcelles[0], 2025);
      const e = DATA.ecritures.filter(function (z) { return z.id === 'ecr_deprec_pc1_2025'; })[0];
      return { m: e.montant, id: e.vv_id === v2.rec.id, ver: e.vv_version, acte: e.vv_acte };
    });
    assert.equal(r.m, 2000000); assert.equal(r.id, true); assert.equal(r.ver, 2); assert.equal(r.acte, 'Arrêté B');
  } finally { await app.fermer(); }
});
