const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { ouvrirApp, fermerNavigateur } = require('../tests-compta/harness');
after(fermerNavigateur);

test('cession : partenaire financier acquéreur — identité pré-remplie, lien financier_id conservé', async () => {
  const app = await ouvrirApp();
  try {
    const r = await app.page.evaluate(async function () {
      window.toast = function () {}; window.exigerDroit = function () { return true; };
      window.cesGenererEcriture = async function (c) { c.ecriture_vente_id = 'e_' + c.id; }; window.cesGenererCommissions = async function () {};
      DATA.cessions_foncieres = []; DATA.parcelles = [{ id: 'p1', ref: 'P1', superficie: 1000 }];
      DATA.af_financiers = [{ id: 'f1', nom: 'Fonds Sahel', type_personne: 'morale', forme_juridique: 'SA', rccm: 'CI-ABJ-1', ncc: '123', representant: 'M. Kone', representant_qualite: 'DG', tel: '0700000000', email: 'a@b.ci', adresse: 'Abidjan', montant_engagement: 5000000 }];
      DATA.af_versements_financiers = [{ id: 'v1', financier_id: 'f1', montant: 2000000 }];
      cesNew('parcelle:p1');
      const opts = document.getElementById('ces-financier').options.length;
      document.getElementById('ces-financier').value = 'f1'; cesChoisirFinancier();
      const info = document.getElementById('ces-financier-info').textContent;
      const id = function (k) { return document.getElementById(k).value; };
      const pre = { type: id('ces-type'), raison: id('ces-raison'), rccm: id('ces-rccm'), rep: id('ces-rep-nom'), tel: id('ces-tel') };
      document.getElementById('ces-prix').value = 1000000; document.getElementById('ces-superficie').value = 100;
      await cesSave();
      const c = DATA.cessions_foncieres[0];
      return { opts, info, pre, fin: c && c.financier_id, acq: c && c.acquereur, af: c && c.acheteur.financier_id };
    });
    assert.equal(r.opts, 2); assert.match(r.info, /Engagement/);
    assert.deepEqual(r.pre, { type: 'morale', raison: 'Fonds Sahel', rccm: 'CI-ABJ-1', rep: 'M. Kone', tel: '0700000000' });
    assert.equal(r.fin, 'f1'); assert.equal(r.af, 'f1'); assert.match(r.acq, /Fonds Sahel/);
  } finally { await app.fermer(); }
});
