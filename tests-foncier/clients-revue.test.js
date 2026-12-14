const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { ouvrirApp, fermerNavigateur } = require('../tests-compta/harness');
after(fermerNavigateur);

const PREP = function () {
  window.TOASTS = []; window.toast = function (m) { TOASTS.push(m); };
  window.ALERTS = []; window.alert = function (m) { ALERTS.push(m); }; window.confirm = function () { return true; };
  window.exigerDroit = function () { return true; };
  DATA.ecritures = []; DATA.versements = []; DATA.commissions = []; DATA.lots = []; DATA.programmes = [];
};

test('CL1 plus de code en clair : purgé si hash, aucun généré', async () => {
  const app = await ouvrirApp();
  try {
    await app.page.evaluate(PREP);
    const r = await app.page.evaluate(function () {
      DATA.clients = [
        { id: 'a', nom: 'A', mot_de_passe: '12345678', code_acces_hash: 'h', code_acces_salt: 's' },
        { id: 'b', nom: 'B', mot_de_passe: 'client123' },
        { id: 'c', nom: 'C' },
        { id: 'd', nom: 'D', mot_de_passe: '87654321' }
      ];
      migrerClientsAvecMotDePasse();
      return DATA.clients.map(function (c) { return c.mot_de_passe || '-'; });
    });
    assert.deepEqual(r, ['-', '-', '-', '87654321']);
  } finally { await app.fermer(); }
});

test('CL2 suppression refusée avec versement ou commission payée ; permise sans', async () => {
  const app = await ouvrirApp();
  try {
    await app.page.evaluate(PREP);
    const r = await app.page.evaluate(async function () {
      DATA.clients = [{ id: 'c1', nom: 'K', prenoms: 'A' }, { id: 'c2', nom: 'L', prenoms: 'B' }, { id: 'c3', nom: 'M', prenoms: 'C' }];
      DATA.versements = [{ id: 'v1', client_id: 'c1', montant: 100 }];
      DATA.commissions = [{ id: 'k1', client_id: 'c2', statut: 'payee' }];
      await deleteClient('c1'); await deleteClient('c2'); await deleteClient('c3');
      return { ids: DATA.clients.map(function (c) { return c.id; }), alertes: ALERTS.length };
    });
    assert.deepEqual(r.ids, ['c1', 'c2']); assert.equal(r.alertes, 2);
  } finally { await app.fermer(); }
});

test('CL3/CL4 pièce obligatoire à la création, doublon de pièce refusé', async () => {
  const app = await ouvrirApp();
  try {
    await app.page.evaluate(PREP);
    const r = await app.page.evaluate(async function () {
      DATA.clients = [{ id: 'c1', nom: 'KONE', prenoms: 'Awa', piece_num: 'CI 0012345', dossier: 'D1' }];
      APP.editingId = null;
      const set = function (id, v) { let e = document.getElementById(id); if (!e) { e = document.createElement('input'); e.id = id; document.body.appendChild(e); } e.value = v; };
      set('c-nom', 'TRAORE'); set('c-tel', '0701020304'); set('c-tel2', '');
      set('c-piece-num', '');
      TOASTS.length = 0; await saveClient(); const t1 = TOASTS.join('|'); APP._savingClient = false;
      set('c-piece-num', 'ci-0012345');
      TOASTS.length = 0; await saveClient(); const t2 = TOASTS.join('|'); APP._savingClient = false;
      return { t1: t1, t2: t2 };
    });
    assert.match(r.t1, /pièce d'identité obligatoire/); assert.match(r.t2, /déjà enregistrée pour Awa KONE/);
  } finally { await app.fermer(); }
});
