/* Foncier — transfert d'une parcelle entre le stock et les immobilisations (changement de destination), SYSCOHADA révisé.
   Une écriture neutre sur le résultat, valeur = coût d'acquisition comptabilisé (aucune réévaluation : un terrain reste à son coût) :
   • stock → immobilisation : D 22x terrain + D 603x variation de stock / C 3x stock + C 72x production immobilisée (_auto transfert_stk_immo) ;
   • immobilisation → stock : D 3x stock + D 81x valeur comptable / C 22x terrain + C 603x variation de stock (_auto transfert_immo_stk).
   Conditions : parcelle intacte (aucune cession active, sortie, apport, dépréciation non reprise) ; changement du traitement_compta après écriture.
   Les noms _auto évitent les suffixes _immobilisation / _stock pour ne pas être pris pour des sorties (garde serveur, bilan de cession).
   Dépend de foncier-compta.js, foncier-depreciation.js et foncier-apport.js. Historique : p.transferts_compta (jsonb de la parcelle, aucune table).
   Compte 72x et neutralité fiscale à valider par l'expert-comptable. */

var FON_TR_AUTO = /^transfert_(stk_immo|immo_stk)$/;
function fonTrCout(p) { var a = (DATA.ecritures || []).filter(function (e) { return e.id === 'ecr_acq_parcelle_' + p.id; })[0]; return a ? Math.round(parseFloat(a.montant) || 0) : 0; }
/* Motif de refus, ou '' si le transfert est possible. */
function fonTrControler(p, o) {
  if (!p) return 'Parcelle introuvable.';
  var de = fonTraitementCompta(p), vers = o.vers;
  if (!de) return 'La parcelle doit avoir un traitement comptable.';
  if (vers !== 'immobilisation' && vers !== 'stock') return 'Destination invalide.';
  if (vers === de) return 'La parcelle est déjà en ' + de + '.';
  if (!o.date || isNaN(Date.parse(o.date))) return 'Date invalide.';
  if (fonTrCout(p) <= 0) return 'Acquisition non comptabilisée : enregistrez-la d\'abord.';
  if (p.apport_capital_id) return 'Parcelle apportée au capital.';
  if ((DATA.cessions_foncieres || []).some(function (x) { return x.source_key === 'parcelle:' + p.id && fonCessionActive(x); })) return 'Une cession est active sur la parcelle.';
  if ((DATA.ecritures || []).some(function (e) { return e.parcelle_id === p.id && /^(sortie_parcelle_|annul_sortie_parcelle)/.test(e._auto || ''); })) return 'Une sortie est comptabilisée sur la parcelle.';
  if (fonApSoldeDep(p.id, '9999-12-31') > 0.5) return 'Dépréciation constatée : reprenez-la (clôture, valeur vénale) avant le transfert.';
  var der = (p.transferts_compta || []).filter(function (t) { return t.statut !== 'annule'; }).slice(-1)[0];
  if (der && String(o.date) < String(der.date)) return 'Date antérieure au dernier transfert (' + der.date + ').';
  if (String(o.date) < String(p.date_acquisition || '')) return 'Date antérieure à l\'acquisition.';
  return '';
}
function fonTrLignes(p, o) {
  var m = fonTrCout(p), de = fonTraitementCompta(p), lib = ' — transfert ' + de + ' → ' + o.vers + ' · parcelle ' + (p.ref || p.id), L = _fonLigne;
  if (o.vers === 'immobilisation') return { auto: 'transfert_stk_immo', montant: m, lignes: [
    L(fonCompteConforme('parcelle_immo'), 'D', m, 'Entrée en immobilisations' + lib), L(fonCompteConforme('terrain_variation'), 'D', m, 'Sortie de stock (variation)' + lib),
    L(fonCompteConforme('terrain_stock'), 'C', m, 'Sortie de stock' + lib), L(fonCompteConforme('transfert_production_immo'), 'C', m, 'Production immobilisée' + lib)] };
  return { auto: 'transfert_immo_stk', montant: m, lignes: [
    L(fonCompteConforme('terrain_stock'), 'D', m, 'Entrée en stock' + lib), L(fonCompteConforme('cession_vnc'), 'D', m, 'Sortie d\'immobilisation (valeur comptable)' + lib),
    L(fonCompteConforme('parcelle_immo'), 'C', m, 'Sortie d\'immobilisation' + lib), L(fonCompteConforme('terrain_variation'), 'C', m, 'Entrée en stock (variation)' + lib)] };
}
async function fonTrComptabiliser(o) {
  var p = (DATA.parcelles || []).filter(function (x) { return x.id === o.parcelle_id; })[0], err = fonTrControler(p, o); if (err) return { erreur: err };
  var prog = (DATA.programmes || []).filter(function (g) { return g.id === p.programme_id; })[0], de = fonTraitementCompta(p), id = 'tr_' + uid(), x;
  try { x = fonTrLignes(p, o); } catch (e) { return { erreur: 'Compte non conforme ou non paramétré : ' + String(e && e.message || e) }; }
  var eid = 'ecr_transfert_' + id, r = await _fonPoserEcriture(eid, { ref: 'TRF-' + (p.ref || p.id), date: o.date, piece: 'TRF-' + (o.ref || p.ref || p.id), libelle: 'Transfert ' + de + ' → ' + o.vers + ' — parcelle ' + (p.ref || p.id),
    lignes: x.lignes, compte_debit: x.lignes[0].compte, compte_credit: x.lignes[x.lignes.length - 1].compte, montant: x.montant, division: (prog && prog.division_id) || '', type: 'actif', journal: 'OD',
    _auto: x.auto, parcelle_id: p.id, source: 'transfert_foncier', transfert_id: id, created_at: today() });
  if (r.verrou) return { erreur: 'Écriture refusée : ' + r.verrou + '. Rien n\'a été modifié.' };
  p.transferts_compta = (p.transferts_compta || []).concat([{ id: id, date: o.date, de: de, vers: o.vers, montant: x.montant, ecriture: eid, motif: o.motif || '', statut: 'comptabilise' }]);
  p.traitement_compta = o.vers; await dbPut('parcelles', p); if (typeof syncToSupabase === 'function') syncToSupabase('pi_parcelles', p);
  return { ok: true, transfert: p.transferts_compta[p.transferts_compta.length - 1], ecriture: r.ecriture };
}
/* Annulation du dernier transfert seulement, si l'écriture n'est ni visée ni dans un exercice clos et si rien n'a été passé depuis. */
async function fonTrAnnuler(pid) {
  var p = (DATA.parcelles || []).filter(function (x) { return x.id === pid; })[0]; if (!p) return { erreur: 'Parcelle introuvable.' };
  var t = (p.transferts_compta || []).filter(function (x) { return x.statut !== 'annule'; }).slice(-1)[0]; if (!t) return { erreur: 'Aucun transfert à annuler.' };
  if ((DATA.ecritures || []).some(function (e) { return e.parcelle_id === p.id && e.id !== t.ecriture && String(e.date || '') >= String(t.date) && /^(sortie_parcelle_|annul_sortie_parcelle|apport_|(reprise_)?depreciation_parcelle_)/.test(e._auto || ''); })) return { erreur: 'Des écritures ont été passées depuis le transfert.' };
  if ((DATA.cessions_foncieres || []).some(function (x) { return x.source_key === 'parcelle:' + p.id && fonCessionActive(x); })) return { erreur: 'Une cession est active sur la parcelle.' };
  var e = (DATA.ecritures || []).filter(function (x) { return x.id === t.ecriture; })[0];
  var v = e ? (ecrEstValidee(e) ? 'écriture visée' : ecrsVerrouillees([e])) : '';
  if (v) return { erreur: 'Annulation refusée : ' + v + '. Passez une contre-passation.' };
  if (e) await _fonRetirerEcriture(e.id);
  t.statut = 'annule'; t.annule_le = today(); p.traitement_compta = t.de; await dbPut('parcelles', p); if (typeof syncToSupabase === 'function') syncToSupabase('pi_parcelles', p);
  return { ok: true };
}

/* ── Interface ── */
function fonTrOuvrir() {
  var el = document.getElementById('modal-transfert');
  if (!el) { el = document.createElement('div'); el.className = 'modal-overlay'; el.id = 'modal-transfert'; document.body.appendChild(el); }
  el.classList.add('open'); fonTrRendre();
}
function fonTrForm() { var g = function (i) { return (document.getElementById(i) || {}).value || ''; }; return { parcelle_id: g('tr-parc'), date: g('tr-date') || today(), motif: g('tr-motif'), vers: '' }; }
/* Motif d'exclusion de la liste, ou '' si la parcelle est transférable. Lecture seule : aucune donnée modifiée. */
function fonTrMotifExclusion(p) {
  if (p.fusionnee_dans) return 'Fusionnée dans une autre parcelle';
  if (p.decoupee_dans) return 'Découpée (remplacée par ses lots)';
  if (!fonTraitementCompta(p)) return 'Traitement comptable non défini (stock ou immobilisation) : fiche parcelle → Modifier';
  if (fonTrCout(p) <= 0) return 'Acquisition non comptabilisée : comptabilisez-la depuis la fiche parcelle';
  return '';
}
function fonTrExclues() { return (DATA.parcelles || []).map(function (p) { return [p, fonTrMotifExclusion(p)]; }).filter(function (x) { return x[1]; }); }
function fonTrOuvrirFiche(id) { closeModal('modal-transfert'); if (typeof openParcelle === 'function') openParcelle(id); }
function fonTrRendre() {
  var el = document.getElementById('modal-transfert'); if (!el) return;
  var E = escHtml, keep = fonTrForm(), parcs = (DATA.parcelles || []).filter(function (p) { return !fonTrMotifExclusion(p); }), exc = fonTrExclues();
  var p = parcs.filter(function (x) { return x.id === keep.parcelle_id; })[0], vers = p ? (fonTraitementCompta(p) === 'stock' ? 'immobilisation' : 'stock') : '', err = p ? fonTrControler(p, { date: keep.date, vers: vers }) : '';
  var hist = []; parcs.forEach(function (x) { (x.transferts_compta || []).forEach(function (t) { if (t.statut !== 'annule') hist.push([x, t]); }); });
  el.innerHTML = '<div class="modal" style="max-width:860px;"><div class="modal-header"><h3>🔁 Transfert stock ↔ immobilisation</h3><button class="btn btn-secondary btn-icon" onclick="closeModal(\'modal-transfert\')">✕</button></div><div class="modal-body">'
    + '<div style="font-size:11.5px;color:var(--blanc-dim);margin-bottom:8px;">Changement de destination au <b>coût d\'acquisition</b> (aucune réévaluation, résultat neutre). Impossible si une cession, sortie, apport ou dépréciation est en cours sur la parcelle. Écriture en brouillon à viser. <b>À valider avec l\'expert-comptable.</b></div>'
    + '<div class="form-grid"><div class="form-group"><label style="font-size:11px;">Parcelle *</label><select class="form-control" id="tr-parc" onchange="fonTrRendre()"><option value="">— Choisir —</option>' + parcs.map(function (x) { return '<option value="' + E(x.id) + '"' + (x.id === keep.parcelle_id ? ' selected' : '') + '>' + E((x.ref || x.id) + ' · ' + fonTraitementCompta(x)) + '</option>'; }).join('') + '</select></div>'
    + '<div class="form-group"><label style="font-size:11px;">Date *</label><input type="date" class="form-control" id="tr-date" value="' + E(keep.date) + '" onchange="fonTrRendre()"></div>'
    + '<div class="form-group"><label style="font-size:11px;">Motif (décision, PV)</label><input class="form-control" id="tr-motif" value="' + E(keep.motif) + '"></div></div>'
    + (p ? '<div style="margin:10px 0;font-size:12px;border:1px solid var(--bord);border-radius:6px;padding:8px;">' + E(fonTraitementCompta(p)) + ' → <b>' + E(vers) + '</b> · valeur transférée <b>' + fmtF(fonTrCout(p)) + '</b>' + (err ? '<br><span style="color:#e55;">⛔ ' + E(err) + '</span>' : '') + '</div>' : '')
    + '<button class="btn btn-primary btn-sm"' + (p && !err ? '' : ' disabled') + ' onclick="fonTrEnregistrerUI()">Comptabiliser le transfert</button>'
    + (exc.length ? '<details style="margin-top:14px;border:1px solid var(--bord);border-radius:6px;padding:8px;"' + (parcs.length ? '' : ' open') + '><summary style="cursor:pointer;font-size:12px;font-weight:700;">' + exc.length + ' parcelle(s) non proposée(s) — motifs</summary><table style="width:100%;font-size:12px;margin-top:6px;"><tbody>'
      + exc.map(function (x) { return '<tr><td style="padding:3px 4px;white-space:nowrap;">' + E(x[0].ref || x[0].id) + '</td><td style="padding:3px 4px;color:var(--blanc-dim);">' + E(x[1]) + '</td><td style="text-align:right;"><button class="btn btn-secondary btn-sm" onclick="fonTrOuvrirFiche(\'' + E(x[0].id) + '\')">Ouvrir</button></td></tr>'; }).join('')
      + '</tbody></table></details>' : '')
    + '<div style="font-size:12px;font-weight:700;margin:16px 0 4px;">Transferts enregistrés (' + hist.length + ')</div><table style="width:100%;font-size:12px;"><tbody>'
    + (hist.length ? hist.map(function (h) { return '<tr><td>' + E(h[1].date) + '</td><td>' + E(h[0].ref || h[0].id) + '</td><td>' + E(h[1].de + ' → ' + h[1].vers) + '</td><td style="text-align:right;">' + fmtF(h[1].montant) + '</td><td><button class="btn btn-secondary btn-sm" onclick="fonTrAnnulerUI(\'' + E(h[0].id) + '\')">Annuler le dernier</button></td></tr>'; }).join('') : '<tr><td style="color:var(--blanc-dim);padding:6px;">Aucun transfert.</td></tr>')
    + '</tbody></table></div></div>';
}
async function fonTrEnregistrerUI() {
  if (!exigerDroit('Comptabilite', 'c', 'un transfert stock / immobilisation')) return;
  var o = fonTrForm(), p = (DATA.parcelles || []).filter(function (x) { return x.id === o.parcelle_id; })[0]; if (!p) return;
  o.vers = fonTraitementCompta(p) === 'stock' ? 'immobilisation' : 'stock';
  var r = await fonTrComptabiliser(o); if (r.erreur) { toast('⛔ ' + r.erreur, 'error', 9000); return; }
  if (typeof buildBalance === 'function') buildBalance();
  toast('Transfert comptabilisé (brouillon à viser).', 'success', 6000); fonTrRendre();
}
async function fonTrAnnulerUI(pid) {
  if (!exigerDroit('Comptabilite', 's', 'un transfert stock / immobilisation')) return;
  if (!confirm('Annuler le dernier transfert de cette parcelle ?')) return;
  var r = await fonTrAnnuler(pid); if (r.erreur) { toast('⛔ ' + r.erreur, 'error', 9000); return; } fonTrRendre();
}
