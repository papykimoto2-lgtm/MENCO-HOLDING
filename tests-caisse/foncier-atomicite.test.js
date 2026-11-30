/* Signature de protocole / PV et transfert de propriété : le document d'abord, les effets ensuite, retour arrière si l'écriture échoue. */
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { ouvrirApp, fermerNavigateur } = require('./harness');
after(fermerNavigateur);

async function preparer(page) {
  return page.evaluate(function () {
    window.userPeutSurStore = function () { return true; };
    APP.currentUser = { id: 'u1', nom: 'R', role: 'admin' };
    DATA.parcelles = [{ id: 'p1', ref: 'PARC-1', statut_purge: 'A faire' }]; DATA.af_operations = [{ id: 'o1', statut_nego: 'En cours' }];
    DATA.programmes = []; DATA.lots = [{ id: 'l1' }]; DATA.dossiers_fonciers = [];
    DATA.protocoles_purge_fonciers = [{ id: 'pr1', reference: 'PRO-1', statut: 'brouillon', operation_id: 'o1', parcelle_id: 'p1', annexe1: 'oui', annexe2: 'oui', annexe3: 'oui', annexe4: 'oui', annexe5: 'oui', derogation_audit: 'x', montant: 1000 }];
    DATA.pv_remises_fonciers = [{ id: 'pv1', reference: 'PV-1', statut: 'brouillon', lot_id: 'l1', type: 'lot' }];
    window.__ecrits = []; window.toast = function (m) { (window.__toasts = window.__toasts || []).push(m); };
    window.fcEstAdmin = function () { return true; };
    window.fonAuditGoPourProtocole = function () { return false; };
  });
}

test('signature : si le document ne s\'enregistre pas, ni opération ni parcelle ne bougent et la fiche est restaurée', async () => {
  const app = await ouvrirApp(); await preparer(app.page);
  const r = await app.page.evaluate(async function () {
    window.fcDb = async function () { throw new Error('réseau'); };
    await fonRuralAction('protocoles', 'pr1', 'signer');
    return { statut: DATA.protocoles_purge_fonciers[0].statut, date: DATA.protocoles_purge_fonciers[0].date_signature || null, op: DATA.af_operations[0].statut_nego, pc: DATA.parcelles[0].statut_purge, file: FON_EFFETS.length };
  });
  assert.deepEqual(r, { statut: 'brouillon', date: null, op: 'En cours', pc: 'A faire', file: 0 });
});

test('signature réussie : le document est enregistré avant les effets, puis opération et parcelle sont mises à jour', async () => {
  const app = await ouvrirApp(); await preparer(app.page);
  const r = await app.page.evaluate(async function () {
    var ordre = [];
    window.fcDb = async function (s) { ordre.push('doc:' + s); };
    var put = window.dbPut; window.dbPut = async function (s, o) { ordre.push('effet:' + s); return true; };
    await fonRuralAction('protocoles', 'pr1', 'signer'); window.dbPut = put;
    return { ordre: ordre, statut: DATA.protocoles_purge_fonciers[0].statut, op: DATA.af_operations[0].statut_nego, pc: DATA.parcelles[0].statut_purge };
  });
  assert.equal(r.ordre[0].startsWith('doc:'), true);
  assert.deepEqual(r.ordre.slice(1).filter(function (x) { return x !== 'effet:audit_log'; }).sort(), ['effet:af_operations', 'effet:parcelles']);
  assert.equal(r.statut, 'signe'); assert.match(r.op, /Protocole de purge signé/); assert.equal(r.pc, 'Protocole signé');
});

test('signature : un effet refusé est signalé, journalisé, et n\'empêche pas les autres', async () => {
  const app = await ouvrirApp(); await preparer(app.page);
  const r = await app.page.evaluate(async function () {
    var logs = []; window.logAction = function (a, d) { logs.push(a); };
    window.fcDb = async function () {};
    window.dbPut = async function (s) { return s === 'af_operations' ? false : true; };
    await fonRuralAction('protocoles', 'pr1', 'signer');
    return { statut: DATA.protocoles_purge_fonciers[0].statut, pc: DATA.parcelles[0].statut_purge, logs: logs, toasts: window.__toasts };
  });
  assert.equal(r.statut, 'signe'); assert.equal(r.pc, 'Protocole signé'); assert.ok(r.logs.includes('FONCIER_EFFET_ECHEC'));
  assert.ok(r.toasts.some(function (t) { return /non faite/.test(t) && /opération/.test(t); }));
});

test('PV de remise : le lot n\'est pas modifié si le PV ne s\'enregistre pas', async () => {
  const app = await ouvrirApp(); await preparer(app.page);
  const r = await app.page.evaluate(async function () {
    window.fcDb = async function () { throw new Error('refus'); };
    await fonRuralAction('pv_lot', 'pv1', 'signer');
    return { statut: DATA.pv_remises_fonciers[0].statut, remise: DATA.lots[0].remise_physique || null };
  });
  assert.deepEqual(r, { statut: 'brouillon', remise: null });
});

test('transfert de propriété : si le nouveau n\'est pas enregistré, l\'ancien propriétaire est rétabli', async () => {
  const app = await ouvrirApp(); await preparer(app.page);
  const r = await app.page.evaluate(async function () {
    DATA.proprietaires_fonciers = [{ id: 'pp1', reference: 'PRP-1', parcelle_id: 'p1', proprietaire: 'Ancien', quote_part: 100, date_debut: '2020-01-01', date_fin: '' }];
    var rep = ['Nouveau', 'vente', 'ACTE-1'], i = 0; window.prompt = function () { return rep[i++]; };
    var ecrits = [];
    window.fcDb = async function (s, rec) { if (rec.proprietaire === 'Nouveau') throw new Error('quote'); ecrits.push(rec.proprietaire + ':' + (rec.date_fin || '-')); };
    await fonRuralAction('proprietaires', 'pp1', 'transferer');
    return { fin: DATA.proprietaires_fonciers[0].date_fin, nb: DATA.proprietaires_fonciers.length, ecrits: ecrits, toasts: window.__toasts };
  });
  assert.equal(r.fin, ''); assert.equal(r.nb, 1);
  assert.equal(r.ecrits[0].startsWith('Ancien:2'), true); assert.equal(r.ecrits[r.ecrits.length - 1], 'Ancien:-');
  assert.ok(r.toasts.some(function (t) { return /Transfert annulé/.test(t); }));
});
