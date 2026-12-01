/* Marque du client : les textes affichés et imprimés suivent le sigle des réglages, sinon la valeur du déploiement ; les identifiants techniques ne bougent pas. */
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { ouvrirApp, fermerNavigateur, PAGE_ERP } = require('./harness');
after(fermerNavigateur);

test('immoMarque : sigle des réglages en priorité, sinon la valeur par défaut du déploiement', async () => {
  const app = await ouvrirApp();
  const r = await app.page.evaluate(() => { DATA.params = DATA.params || {}; var a = (delete DATA.params.sigle, immoMarque()); DATA.params.sigle = '  ACME '; var b = immoMarque(); DATA.params.sigle = ''; return { defaut: IMMO_MARQUE_DEFAUT, a: a, b: b, c: immoMarque() }; });
  assert.equal(r.a, r.defaut); assert.equal(r.b, 'ACME'); assert.equal(r.c, r.defaut); assert.ok(r.defaut.length > 0);
});

test('le rapport territorial imprimé porte la marque du client, pas celle d\'un autre', async () => {
  const app = await ouvrirApp();
  const r = await app.page.evaluate(() => {
    DATA.params = DATA.params || {}; DATA.params.sigle = 'ACME'; DATA.parcelles = []; DATA.couches_territoriales = [];
    var h = fonTerritoireRapportHtml({}, '2026-12-01T10:00:00Z', 'Direction'), toastTxt = '';
    return { h: h, titre: FON_TER_POT_CRITERES.filter((c) => c[0] === 'dispo')[0][1] };
  });
  assert.match(r.h, /ACME GESTION IMMOBILIÈRE — Rapport de contrôle territorial/); assert.ok(!/MENKO|MENCO/.test(r.h), 'aucune autre marque dans le rapport');
});

test('les formats d\'échange gardent leurs identifiants techniques (feuilles et clés d\'import)', async () => {
  const src = fs.readFileSync(PAGE_ERP, 'utf8');
  ['MENKO_OPERATIONS', 'MENKO_LOTS', 'MENKO_WORKFLOW_DOSSIERS', 'id_lot_menko', 'id_dossier_menko', 'Modele_Import_MENKO_ERP_Foncier_V2.xlsx'].forEach((k) => assert.ok(src.includes(k), 'identifiant technique conservé : ' + k));
});

test('plus aucune marque de client en dur dans les textes affichés du foncier et du Territoire', async () => {
  const src = fs.readFileSync(PAGE_ERP, 'utf8');
  ['Classeur Excel MENKO', 'Projet MENKO', 'parcelle(s) MENCO', 'parcelles MENCO)', 'MENKO GESTION IMMOBILIÈRE', "|| 'MENKO HOLDING'", 'Représentant MENKO', 'Réf. MENKO', 'Réf. Dossier MENKO', 'attestation comptable MENKO', 'Référence parcelle MENKO', 'archivage ERP MENKO', "de MENKO. Document indicatif", 'AUD-FON-MENKO-02'].forEach((t) => assert.ok(src.indexOf(t) === -1, 'marque en dur : ' + t));
});
