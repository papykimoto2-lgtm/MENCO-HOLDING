const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { ouvrirApp, fermerNavigateur } = require('../tests-compta/harness');
after(fermerNavigateur);

test('K1 bon lié à une commission payée : ni modifiable ni supprimable ; libre si commission annulée', async () => {
  const app = await ouvrirApp();
  try {
    const r = await app.page.evaluate(async function () {
      window.TOASTS = []; window.toast = function (m) { TOASTS.push(m); };
      window.caisseRoleAdminLike = function () { return true; };
      DATA.ecritures = []; DATA.caisse_mouvements = [];
      DATA.commissions = [{ id: 'c1', statut: 'payee' }, { id: 'c2', statut: 'annulee' }];
      const m1 = { id: 'm1', type: 'sortie', montant: 10, commission_id: 'c1', session_id: 's' };
      const m2 = { id: 'm2', type: 'sortie', montant: 10, commission_id: 'c2', session_id: 's' };
      DATA.caisse_mouvements.push(m1, m2);
      const out = {};
      out.edit1 = caisseCanEditBon(m1); out.edit2 = caisseCanEditBon(m2);
      out.del1 = await _caisseDelMvt(m1);
      out.del1c = await _caisseDelMvt(m1, { depuisCommission: true });
      out.del2 = await _caisseDelMvt(m2);
      out.toasts = TOASTS.length;
      return out;
    });
    assert.equal(r.edit1, false); assert.equal(r.edit2, true);
    assert.equal(r.del1, false); assert.notEqual(r.del1c, false); assert.notEqual(r.del2, false);
    assert.equal(r.toasts, 1);
  } finally { await app.fermer(); }
});

test('K7 clôture à solde négatif : explication exigée, trace posée', async () => {
  const app = await ouvrirApp();
  try {
    const r = await app.page.evaluate(async function () {
      window.TOASTS = []; window.toast = function (m) { TOASTS.push(m); };
      window.confirm = function () { return true; };
      window.caisseSessionEstOperable = function () { return true; };
      window.caisseEtatSessionCloud = async function () { return {}; };
      window.caisseSyncEtAlerter = async function () { return true; };
      window.caisseEnvoyerEtatJournalier = function () {};
      DATA.caisses = [{ id: 'k1', nom: 'K', envoi_auto_journalier: false }];
      DATA.caisse_mouvements = [{ id: 'mv', session_id: 's1', caisse_id: 'k1', type: 'sortie', montant: 500, valide: true, statut: 'ventile' }];
      DATA.caisse_sessions = [{ id: 's1', caisse_id: 'k1', statut: 'ouverte', fond_ouverture: 100, ouverte_par: 'x', ouverte_le: new Date().toISOString() }];
      const set = function (id, v) { let e = document.getElementById(id); if (!e) { e = document.createElement('input'); e.id = id; document.body.appendChild(e); } e.value = v; };
      set('ccl-caisse-id', 'k1'); set('ccl-fond-reel', '0'); set('ccl-explication', ''); set('ccl-motif-attente', ''); set('ccl-motif-admin', '');
      await caisseCloturer();
      const sans = DATA.caisse_sessions[0].statut;
      document.getElementById('ccl-explication').value = 'Entrée non saisie';
      await caisseCloturer();
      const s = DATA.caisse_sessions[0];
      return { sans: sans, apres: s.statut, neg: s.solde_negatif_cloture, toasts: TOASTS };
    });
    assert.equal(r.sans, 'ouverte'); assert.equal(r.apres, 'cloturee'); assert.equal(r.neg, true);
  } finally { await app.fermer(); }
});
