const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { ouvrirApp, fermerNavigateur } = require('./harness');
after(fermerNavigateur);

test('Diagnostic paiements : anomalies détectées avec cause et correction, rien modifié', async () => {
  const app = await ouvrirApp();
  try {
    const r = await app.page.evaluate(function () {
      window.hasRole = function () { return true; };
      DATA.clients = [{ id: 'c1', nom: 'KONE', prenoms: 'A', montant_total: 1500000 }];
      const V = function (id, extra) { return Object.assign({ id: id, client_id: 'c1', date: '2026-01-10', montant: 1000000, mode: 'especes', type: 'mensualite', ref: 'VRS-' + id }, extra); };
      DATA.versements = [V('v1'), V('v2'), V('v3', { date: '2026-02-01', mode: 'virement', reference: '' })];
      DATA.ecritures = [{ id: 'ecr_vrs_fantome', montant: 500000, date: '2026-01-01', libelle: 'x' }];
      const avant = JSON.stringify([DATA.versements, DATA.ecritures]);
      const d = pmDiagnostic(pmCtlCalculer()).filter(function (x) { return x.nb; });
      pmCtlOuvrir(); const html = document.getElementById('pmctl-corps').innerHTML;
      return { codes: d.map(function (x) { return x.code; }), tout: d.every(function (x) { return x.cause && x.corr; }), html: html, intact: avant === JSON.stringify([DATA.versements, DATA.ecritures]),
        nbSurp: pmCtlCalculer().surpayes.length, ref: pmCtlCalculer().sansref.length };
    });
    ['P1', 'P2', 'P4', 'P5', 'P7'].forEach(function (c) { assert.ok(r.codes.includes(c), c); });
    assert.ok(r.tout); assert.ok(r.intact); assert.equal(r.ref, 1); assert.equal(r.nbSurp, 1);
    assert.match(r.html, /Cause probable/); assert.match(r.html, /Correction proposée/);
  } finally { await app.fermer(); }
});
