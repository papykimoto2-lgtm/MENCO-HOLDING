const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { ouvrirApp, fermerNavigateur } = require('./harness');
after(fermerNavigateur);

const PREP = function () {
  window.TOASTS = []; window.toast = function (m) { TOASTS.push(m); };
  window.confirm = function () { return true; }; window.prompt = function () { return '1'; };
  DATA.params.comptes_defaut = Object.assign(DATA.params.comptes_defaut || {}, { comm_com_charge: '622', comm_com_provision: '467', comm_app_charge: '6221', comm_app_provision: '468', treso_caisse: '571', treso_banque: '521' });
  DATA.ecritures = []; DATA.caisse_mouvements = [];
  DATA.versements = ['v1','v2','v3'].map(function (i) { return { id: i, client_id: 'cli1', montant: 1000, date: '2026-01-01' }; });
  DATA.clients = [{ id: 'cli1', nom: 'KONE', prenoms: 'A', programme_id: '' }]; DATA.programmes = [];
  DATA.apporteurs = [{ id: 'ap1', nom: 'TRAORE', prenoms: 'M', tel: '0101', statut: 'actif' }];
  window.COMM = function (extra) { return Object.assign({ id: 'c1', versement_id: 'v1', client_id: 'cli1', client_nom: 'A KONE', apporteur_id: 'ap1', beneficiaire: 'M TRAORE', type_beneficiaire: 'apporteur', type_versement: 'souscription', taux: 10, montant_base: 1000000, montant_comm: 100000, date_versement: '2026-01-10', statut: 'a_payer' }, extra || {}); };
};

test('C7 charge, règlement et extourne portent le tiers sur la ligne 468 ; pièces équilibrées', async () => {
  const app = await ouvrirApp();
  try {
    await app.page.evaluate(PREP);
    const r = await app.page.evaluate(async function () {
      const c = COMM(); DATA.commissions = [c];
      await comptabiliserCommission(c, true);
      const ch = DATA.ecritures[0];
      await payerCommission('c1', { ref: 'V1', mode: 'virement', silencieux: true });
      const rg = DATA.ecritures.find(function (e) { return e.source === 'paiement_commission'; });
      const c2 = COMM({ id: 'c2', versement_id: 'v2' }); DATA.commissions.push(c2); await comptabiliserCommission(c2, true); await annulerCommission('c2');
      const ex = DATA.ecritures.find(function (e) { return e.source === 'extourne_commission'; });
      const eq = function (e) { return e.lignes.reduce(function (a, l) { return a + (l.sens === 'D' ? l.montant : -l.montant); }, 0); };
      const t = function (e) { return e.lignes.filter(function (l) { return l.compte === '468'; }).map(function (l) { return l.sens + ':' + l.tiers_id; }); };
      return { ch: t(ch), rg: t(rg), ex: t(ex), eqs: [eq(ch), eq(rg), eq(ex)] };
    });
    assert.deepEqual(r.ch, ['C:ap1']); assert.deepEqual(r.rg, ['D:ap1']); assert.deepEqual(r.ex, ['D:ap1']); assert.deepEqual(r.eqs, [0, 0, 0]);
  } finally { await app.fermer(); }
});

test('C5 exercice du versement clôturé : charge datée du jour, pièce annotée ; tout clos : refus', async () => {
  const app = await ouvrirApp();
  try {
    await app.page.evaluate(PREP);
    const r = await app.page.evaluate(async function () {
      DATA.params.cloture_2026 = false; DATA.params.cloture_2025 = true;
      const c = COMM({ date_versement: '2025-06-01' }); DATA.commissions = [c];
      await comptabiliserCommission(c, true);
      const e = DATA.ecritures[0];
      const an = today().slice(0, 4);
      DATA.params['cloture_' + an] = true;
      const c2 = COMM({ id: 'c2', versement_id: 'v2', date_versement: '2025-06-02' }); DATA.commissions.push(c2);
      const avant = DATA.ecritures.length; await comptabiliserCommission(c2, true);
      return { date: e.date, jour: today(), note: e.notes, c2: !!c2.ecriture_id, ajout: DATA.ecritures.length - avant, t: TOASTS.join('|') };
    });
    assert.equal(r.date, r.jour); assert.match(r.note, /clôturé : charge constatée/); assert.equal(r.c2, false); assert.equal(r.ajout, 0); assert.match(r.t, /Commission non comptabilisée/);
  } finally { await app.fermer(); }
});

test('C3 droit refusé : ni paiement ni annulation', async () => {
  const app = await ouvrirApp();
  try {
    await app.page.evaluate(PREP);
    const r = await app.page.evaluate(async function () {
      const c = COMM(); DATA.commissions = [c];
      const origE = window.exigerDroit; window.exigerDroit = function (m, a, l) { toast('Votre profil ne permet pas de ' + (l || '')); return false; };
      await payerCommission('c1', { ref: 'x', mode: 'virement', silencieux: true }); const s1 = c.statut;
      await annulerCommission('c1'); const s2 = c.statut;
      window.exigerDroit = origE;
      return { s1, s2, ecr: DATA.ecritures.length, t: TOASTS.join('|') };
    });
    assert.equal(r.s1, 'a_payer'); assert.equal(r.s2, 'a_payer'); assert.equal(r.ecr, 0); assert.match(r.t, /ne permet pas/);
  } finally { await app.fermer(); }
});

test('C4 règlement en espèces : bon de sortie lié ; solde insuffisant et session clôturée refusés', async () => {
  const app = await ouvrirApp();
  try {
    await app.page.evaluate(PREP);
    const r = await app.page.evaluate(async function () {
      const j = today();
      DATA.caisses = [{ id: 'k1', nom: 'Caisse 1', compte: '571', actif: true }];
      DATA.caisse_sessions = [{ id: 's1', caisse_id: 'k1', date: j, statut: 'ouverte', fond_ouverture: 500000 }];
      const c = COMM(); DATA.commissions = [c];
      const ok = await payerCommission('c1', { ref: 'E1', mode: 'especes', silencieux: true });
      const m = DATA.caisse_mouvements[0], rg = DATA.ecritures.find(function (e) { return e.source === 'paiement_commission'; });
      const res = { ok, statut: c.statut, nb: DATA.caisse_mouvements.length, type: m && m.type, mt: m && m.montant, lien: m && m.ecriture_id === rg.id, cpt: rg.compte_credit, solde: caisseSoldeSession(DATA.caisse_sessions[0]), mvtId: c.mvt_caisse_id === m.id };
      const c2 = COMM({ id: 'c2', versement_id: 'v2', montant_comm: 900000 }); DATA.commissions.push(c2);
      const ok2 = await payerCommission('c2', { ref: 'E2', mode: 'especes', silencieux: true });
      res.insuf = { ok2: ok2 || false, statut: c2.statut, nb: DATA.caisse_mouvements.length, t: TOASTS.join('|') };
      DATA.caisse_sessions[0].statut = 'cloturee';
      const c3 = COMM({ id: 'c3', versement_id: 'v3', montant_comm: 1000 }); DATA.commissions.push(c3);
      const ok3 = await payerCommission('c3', { ref: 'E3', mode: 'especes', silencieux: true });
      res.clos = { ok3: ok3 || false, statut: c3.statut };
      return res;
    });
    assert.equal(r.ok, true); assert.equal(r.statut, 'payee'); assert.equal(r.nb, 1); assert.equal(r.type, 'sortie'); assert.equal(r.mt, 100000);
    assert.equal(r.lien, true); assert.equal(r.cpt, '571'); assert.equal(r.solde, 400000); assert.equal(r.mvtId, true);
    assert.equal(r.insuf.ok2, false); assert.equal(r.insuf.statut, 'a_payer'); assert.equal(r.insuf.nb, 1); assert.match(r.insuf.t, /Solde de caisse insuffisant/);
    assert.equal(r.clos.ok3, false); assert.equal(r.clos.statut, 'a_payer');
  } finally { await app.fermer(); }
});

test('C2 taux apporteur : 0 conservé, vide = global, hors bornes refusé', async () => {
  const app = await ouvrirApp();
  try {
    await app.page.evaluate(PREP);
    const r = await app.page.evaluate(async function () {
      DATA.apporteurs = [];
      openApporteurModal(); await new Promise(function (r) { setTimeout(r, 50); });
      const set = function (id, v) { document.getElementById(id).value = v; };
      set('ap-nom', 'ZADI'); set('ap-tel', '0707'); set('ap-statut', 'actif');
      set('ap-taux-souscription', '0'); set('ap-taux-regulier', '');
      await saveApporteur(); const a = DATA.apporteurs[0];
      const res = { s: a && a.taux_souscription, r: a && a.taux_regulier };
      APP.editingId = null; DATA.apporteurs = [];
      set('ap-nom', 'ZADI2'); set('ap-tel', '0708'); set('ap-taux-souscription', '150'); TOASTS.length = 0;
      await saveApporteur(); res.refus = DATA.apporteurs.length; res.t = TOASTS.join('|');
      return res;
    });
    assert.equal(r.s, 0); assert.equal(r.r, ''); assert.equal(r.refus, 0); assert.match(r.t, /invalide/);
  } finally { await app.fermer(); }
});

test('C1 portail apporteur : totaux sur montant_comm, annulées exclues', async () => {
  const app = await ouvrirApp();
  try {
    await app.page.evaluate(PREP);
    const r = await app.page.evaluate(async function () {
      DATA.commissions = [COMM({ id: 'a', montant_comm: 100000, statut: 'payee' }), COMM({ id: 'b', montant_comm: 50000 }), COMM({ id: 'c', montant_comm: 70000, statut: 'annulee' })];
      DATA.clients = [{ id: 'cli1', nom: 'KONE', apporteur_id: 'ap1', lot_ids: ['l1', 'l2'], montant_total: 1000 }];
      DATA.lots = [{ id: 'l1', numero: 'A1' }, { id: 'l2', numero: 'A2' }];
      SESSION_APPORTEUR = DATA.apporteurs[0];
      ['portail-ap-kpis', 'portail-ap-tbody-dossiers', 'portail-ap-tbody-commissions'].forEach(function (id) { if (!document.getElementById(id)) { const d = document.createElement('div'); d.id = id; document.body.appendChild(d); } });
      window.portailApRenderMessages = function () {}; window.switchPortailApTab = function () {};
      chargerPortailApporteur();
      return { kpi: document.getElementById('portail-ap-kpis').textContent.replace(/\s+/g, ' '), dos: document.getElementById('portail-ap-tbody-dossiers').textContent, com: document.getElementById('portail-ap-tbody-commissions').textContent };
    });
    assert.match(r.kpi, /150\D*000/); assert.match(r.kpi, /100\D*000/); assert.match(r.kpi, /50\D*000/); assert.match(r.dos, /A1, A2/); assert.doesNotMatch(r.com, /70\D*000/);
  } finally { await app.fermer(); }
});

test('C18-C23 règlement refusé : souscripteur, versement ou apporteur absent, doublon', async () => {
  const app = await ouvrirApp();
  try {
    await app.page.evaluate(PREP);
    const r = await app.page.evaluate(async function () {
      const out = {};
      DATA.commissions = [COMM({ id: 'a', client_id: 'inconnu' }), COMM({ id: 'b', versement_id: 'zz' }), COMM({ id: 'c', versement_id: '' }),
        COMM({ id: 'd', apporteur_id: 'fantome' }), COMM({ id: 'e', versement_id: 'v2' }), COMM({ id: 'f', versement_id: 'v2' })];
      ['a', 'b', 'c', 'd'].forEach(function (i) { out[i] = _commMotifsBlocage(DATA.commissions.find(function (x) { return x.id === i; })).join('|'); });
      out.e = _commMotifsBlocage(DATA.commissions[4]).length; out.f = _commMotifsBlocage(DATA.commissions[5]).join('|');
      const ok = await payerCommission('a', { ref: 'x', mode: 'virement', silencieux: true });
      out.ok = ok; out.statut = DATA.commissions[0].statut; out.toast = TOASTS.join(' ');
      return out;
    });
    assert.equal(r.a, 'souscripteur absent'); assert.equal(r.b, 'versement supprimé'); assert.equal(r.c, 'aucun versement rattaché');
    assert.equal(r.d, 'apporteur absent'); assert.equal(r.e, 0); assert.equal(r.f, 'doublon');
    assert.ok(!r.ok); assert.equal(r.statut, 'a_payer'); assert.match(r.toast, /Règlement impossible/);
  } finally { await app.fermer(); }
});
