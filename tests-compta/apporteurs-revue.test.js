const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { ouvrirApp, fermerNavigateur } = require('./harness');
after(fermerNavigateur);

const PREP = function () {
  window.TOASTS = []; window.toast = function (m) { TOASTS.push(m); };
  window.CONF = []; window.ANS = true; window.confirm = function (m) { CONF.push(m); return ANS; };
  window.renderApporteurs = function () {}; window.buildKPIsApporteurs = function () {};
  DATA.apporteurs = [{ id: 'a1', nom: 'TRAORE', prenoms: 'M', tel: '07 00 11 22', email: 'm@x.ci', statut: 'actif' }];
  DATA.commissions = []; DATA.clients = [];
  window.saisir = async function (o) {
    APP.editingId = o.id || null;
    openApporteurModal(o.id || undefined);
    const set = function (id, v) { document.getElementById(id).value = v; };
    set('ap-nom', o.nom); set('ap-tel', o.tel); set('ap-email', o.email || ''); set('ap-statut', 'actif');
    TOASTS.length = 0; await saveApporteur();
  };
};

test('C15 doublon téléphone (formats différents) ou email refusé ; fiche existante en doublon modifiable', async () => {
  const app = await ouvrirApp();
  try {
    await app.page.evaluate(PREP);
    const r = await app.page.evaluate(async function () {
      await saisir({ nom: 'ZADI', tel: '0700-1122' }); const a = DATA.apporteurs.length, ta = TOASTS.join('|');
      await saisir({ nom: 'ZADI', tel: '0909', email: 'M@X.CI' }); const b = DATA.apporteurs.length, tb = TOASTS.join('|');
      await saisir({ nom: 'ZADI', tel: '0909', email: 'z@x.ci' }); const c = DATA.apporteurs.length;
      DATA.apporteurs[0].tel = '0909';   /* ancienne donnée en doublon avec la nouvelle fiche */
      await saisir({ id: 'a1', nom: 'TRAORE MODIF', tel: '0909', email: 'm@x.ci' });
      return { a, ta, b, tb, c, modif: DATA.apporteurs.find(function (x) { return x.id === 'a1'; }).nom };
    });
    assert.equal(r.a, 1); assert.match(r.ta, /téléphone/); assert.equal(r.b, 1); assert.match(r.tb, /email/); assert.equal(r.c, 2);
    assert.equal(r.modif, 'TRAORE MODIF');
  } finally { await app.fermer(); }
});

test('C12 suppression : refusée avec commissions à payer ; dossier rattaché → désactivation ; sinon supprimée', async () => {
  const app = await ouvrirApp();
  try {
    await app.page.evaluate(PREP);
    const r = await app.page.evaluate(async function () {
      DATA.commissions = [{ id: 'c1', apporteur_id: 'a1', statut: 'a_payer', montant_comm: 5000 }, { id: 'c2', apporteur_id: 'a1', statut: 'payee', montant_comm: 1000 }];
      TOASTS.length = 0; await deleteApporteur('a1'); const bloque = { n: DATA.apporteurs.length, t: TOASTS.join('|') };
      DATA.commissions = [{ id: 'c2', apporteur_id: 'a1', statut: 'payee', montant_comm: 1000 }];
      DATA.clients = [{ id: 'k1', apporteur_id: 'a1' }]; ANS = true;
      await deleteApporteur('a1'); const desactive = { n: DATA.apporteurs.length, statut: DATA.apporteurs[0].statut };
      DATA.clients = []; DATA.apporteurs[0].statut = 'actif';
      await deleteApporteur('a1'); return { bloque, desactive, final: DATA.apporteurs.length };
    });
    assert.equal(r.bloque.n, 1); assert.match(r.bloque.t, /1 commission\(s\) à payer/);
    assert.equal(r.desactive.n, 1); assert.equal(r.desactive.statut, 'resilie'); assert.equal(r.final, 0);
  } finally { await app.fermer(); }
});

test('C17 portail : versements en texte additionnés, plusieurs lots affichés', async () => {
  const app = await ouvrirApp();
  try {
    await app.page.evaluate(PREP);
    const r = await app.page.evaluate(function () {
      DATA.clients = [{ id: 'k1', nom: 'KONE', apporteur_id: 'a1', lot_ids: ['l1', 'l2'], montant_total: 1000 }];
      DATA.lots = [{ id: 'l1', numero: 'A1' }, { id: 'l2', numero: 'A2' }];
      DATA.versements = [{ client_id: 'k1', montant: '100000', type: 'apport' }, { client_id: 'k1', montant: '250000', type: 'mensualite' }, { client_id: 'k1', montant: '5000', type: 'frais_souscription' }];
      SESSION_APPORTEUR = DATA.apporteurs[0];
      ['portail-ap-kpis', 'portail-ap-tbody-dossiers', 'portail-ap-tbody-commissions'].forEach(function (id) { if (!document.getElementById(id)) { const d = document.createElement('div'); d.id = id; document.body.appendChild(d); } });
      window.portailApRenderMessages = function () {}; window.switchPortailApTab = function () {};
      chargerPortailApporteur();
      return document.getElementById('portail-ap-tbody-dossiers').textContent;
    });
    assert.match(r, /A1, A2/); assert.match(r, /350\D*000/); assert.doesNotMatch(r, /355\D*000/);
  } finally { await app.fermer(); }
});
