/* Foncier — comptabilité SYSCOHADA des parcelles (lot L4) : acquisition, sortie à la cession, contrepartie en nature.
   Extrait de menko-immo.html (audit L4 #10) sans changement de comportement. Chargé par <script src> AVANT le script principal :
   toutes les fonctions sont globales ; leurs dépendances (DATA, dbPut, toast, requireCompteDefaut, ecrsVerrouillees…) sont résolues à l'appel.
   Tests : tests-foncier/foncier_compta.test.js, tests-compta/parcelle-contrepartie-nature.test.js. */

/* ═══ Foncier urbain et rural — lot L4 : comptabilité SYSCOHADA des parcelles (acquisition et sortie) ═══
   Choix par parcelle (champ « Traitement comptable ») : 'immobilisation' (compte 22x) ou 'stock' (terrain destiné à la vente).
   Vide = aucune écriture (comportement historique, aucune parcelle existante n'est touchée).
   Acquisition : le coût d'entrée = prix + frais de mutation + bornage + notaire (frais accessoires incorporés au coût).
     Immobilisation : D 22x Terrains (une ligne par composante) / C contrepartie (401/521).
     Stock          : D 601 Achat / C contrepartie, puis D stock (3xx) / C variation de stock (603x).
   Sortie à la cession (proportionnelle à la superficie cédée) :
     Immobilisation : D 81x Valeur comptable des cessions / C 22x.   Stock : D variation de stock / C stock.
   Les numéros de compte sont ceux du plan paramétré (Paramètres › Comptes par défaut) ; la CLASSE est contrôlée.
   Une écriture visée ou dans un exercice clos n'est jamais modifiée. Numéros de sous-comptes : à valider par l'expert-comptable. */
var FON_COMPTA_CLASSES = { parcelle_immo: ['22', 'Terrains (classe 22)'], terrain_stock: ['3', 'Stocks (classe 3)'], cession_vnc: ['81', 'Valeur comptable des cessions (81)'], cession_produit_immo: ['82', 'Produits des cessions d\'immobilisations (82)'], cession_produit_stock: ['70', 'Ventes de terrains en stock (70)'], terrain_achat: ['60', 'Achats (60)'], terrain_variation: ['603', 'Variations de stocks (603)'], encours_stock: ['3', 'Stocks (classe 3)'], encours_variation: ['73', 'Variation des stocks de biens produits (73)'], produits_finis_stock: ['3', 'Stocks (classe 3)'], produits_finis_variation: ['73', 'Variation des stocks de biens produits (73)'], terrain_contrepartie_nature: ['4', 'Comptes de tiers (classe 4)'], contrep_produit_viab: ['70', 'Prestations de services (70)'], deprec_terrain_immo: ['29', 'Dépréciations des immobilisations (29)'], deprec_terrain_stock: ['39', 'Dépréciations des stocks (39)'], deprec_dotation: ['69', 'Dotations aux provisions et dépréciations (69)'], deprec_reprise: ['79', 'Reprises de provisions et dépréciations (79)'], transfert_production_immo: ['72', 'Production immobilisée (72)'], apport_titres: ['26', 'Titres de participation (26)'], apport_capital: ['101', 'Capital social (101)'], apport_prime: ['105', 'Primes liées au capital (105)'] };
/* Surface détenue par l'opérateur (base du prorata du coût et des cessions). Parcelle de convention : surface reçue des propriétaires, sinon surface totale. */
function fonSuperficieStock(p) {
  var tot = parseFloat(p && p.superficie) || 0, rec = parseFloat(p && p.superficie_recue) || 0;
  return rec > 0 ? (tot > 0 ? Math.min(rec, tot) : rec) : tot;
}
/* Date d'écriture au format AAAA-MM-JJ : accepte une date ou un horodatage ISO ; valeur invalide → repli, jamais d'heure collée. */
function fonDateEcriture() {
  for (var i = 0; i < arguments.length; i++) {
    var v = String(arguments[i] || '').slice(0, 10);
    if (/^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(Date.parse(v))) return v;
  }
  return today();
}
function fonTraitementCompta(p) { return p && (p.traitement_compta === 'immobilisation' || p.traitement_compta === 'stock') ? p.traitement_compta : ''; }
function fonCoutAcquisition(p) {
  var N = function (v) { return parseFloat(v) || 0; };
  var comp = [['Prix d\'acquisition', N(p.prix_acq)], ['Frais de mutation', N(p.frais_mutation)], ['Frais de bornage', N(p.frais_bornage)], ['Frais notariaux', N(p.frais_notaire)],
    ['Contrepartie en nature — viabilisation due aux propriétaires en échange des lots reçus (valeur retenue)', N(p.contrep_viab), 'nature']].filter(function (c) { return c[1] > 0; });
  return { composantes: comp, total: comp.reduce(function (s, c) { return s + c[1]; }, 0), nature: comp.reduce(function (s, c) { return s + (c[2] === 'nature' ? c[1] : 0); }, 0) };
}
/* Compte par défaut dont la classe est contrôlée (écriture non conforme refusée, jamais « hasardeuse »). */
function fonCompteConforme(cle, repli) {
  var code = (repli && !cptDefautSouple(cle, '')) ? repli : requireCompteDefaut(cle), r = FON_COMPTA_CLASSES[cle];
  if (r && String(code).indexOf(r[0]) !== 0) { toast('⚠️ Compte « ' + code + ' » non conforme pour « ' + r[1] + ' » : corrigez Paramètres › Comptes par défaut.', 'error', 7000); throw new Error('COMPTE_NON_CONFORME:' + cle); }
  return code;
}
async function _fonPoserEcriture(id, obj) {
  var exist = (DATA.ecritures || []).find(function (e) { return e.id === id; });
  if (exist) {
    if (ecrEstValidee(exist)) return { ecriture: exist, verrou: 'écriture visée' };
    var v = ecrsVerrouillees([exist], obj.date); if (v) return { ecriture: exist, verrou: v };
  } else { var v2 = ecrsVerrouillees([], obj.date); if (v2) return { verrou: v2 }; }
  var e = Object.assign({}, exist || {}, obj, { id: id });
  var i = DATA.ecritures.findIndex(function (x) { return x.id === id; });
  if (i >= 0) DATA.ecritures[i] = e; else DATA.ecritures.push(e);
  await dbPut('ecritures', e);
  if (typeof syncToSupabase === 'function') syncToSupabase('pi_ecritures', e);
  return { ecriture: e };
}
async function _fonRetirerEcriture(id) {
  var exist = (DATA.ecritures || []).find(function (e) { return e.id === id; });
  if (!exist) return { retire: false };
  if (ecrEstValidee(exist) || ecrsVerrouillees([exist])) return { retire: false, verrou: true };
  await deleteRecord('ecritures', id, { skipIntegrity: true });
  return { retire: true };
}
function _fonLigne(compte, sens, montant, libelle) { return { compte: compte, sens: sens, montant: montant, libelle: libelle }; }
/* Écriture d'acquisition d'une parcelle (idempotente : id ecr_acq_parcelle_<id>). */
async function comptabiliserAcquisitionParcelle(p) {
  if (!DATA.ecritures) DATA.ecritures = [];
  var id = 'ecr_acq_parcelle_' + p.id, mode = fonTraitementCompta(p), cout = fonCoutAcquisition(p);
  if (!mode || cout.total <= 0) { var r0 = await _fonRetirerEcriture(id); return { ok: true, ecriture: null, retire: r0.retire, verrou: r0.verrou }; }
  var cContre = cout.total - cout.nature > 0 ? requireCompteDefaut('terrain_contrepartie') : cptDefautSouple('terrain_contrepartie', ''),
    cNat = cout.nature > 0 ? fonCompteConforme('terrain_contrepartie_nature', cContre) : '', lib = 'Acquisition parcelle ' + (p.ref || p.id) + (p.commune ? ' — ' + p.commune : ''), lignes = [], cptDeb, cptCred;
  if (mode === 'immobilisation') {
    var cImmo = fonCompteConforme('parcelle_immo');
    cout.composantes.forEach(function (c) { lignes.push(_fonLigne(cImmo, 'D', c[1], c[0] + ' — ' + lib)); });
    if (cout.total - cout.nature > 0) lignes.push(_fonLigne(cContre, 'C', cout.total - cout.nature, 'Contrepartie acquisition — ' + lib));
    if (cout.nature > 0) lignes.push(_fonLigne(cNat, 'C', cout.nature, 'Contrepartie en nature (viabilisation due aux propriétaires) — ' + lib));
    cptDeb = cImmo; cptCred = cout.total - cout.nature > 0 ? cContre : cNat;
  } else {
    var cStock = fonCompteConforme('terrain_stock'), cAchat = fonCompteConforme('terrain_achat'), cVar = fonCompteConforme('terrain_variation');
    lignes.push(_fonLigne(cAchat, 'D', cout.total, 'Achat terrain (frais accessoires inclus) — ' + lib));
    if (cout.total - cout.nature > 0) lignes.push(_fonLigne(cContre, 'C', cout.total - cout.nature, 'Contrepartie acquisition — ' + lib));
    if (cout.nature > 0) lignes.push(_fonLigne(cNat, 'C', cout.nature, 'Contrepartie en nature (viabilisation due aux propriétaires) — ' + lib));
    lignes.push(_fonLigne(cStock, 'D', cout.total, 'Entrée en stock — ' + lib), _fonLigne(cVar, 'C', cout.total, 'Variation de stock — ' + lib));
    cptDeb = cStock; cptCred = cout.total - cout.nature > 0 ? cContre : cNat;
  }
  var prog = (DATA.programmes || []).find(function (x) { return x.id === p.programme_id; });
  var res = await _fonPoserEcriture(id, { ref: 'ACQ-' + (p.ref || p.id), date: fonDateEcriture(p.date_acquisition, p.created_at), piece: 'ACQ-' + (p.ref || ''), libelle: lib, lignes: lignes,
    compte_debit: cptDeb, compte_credit: cptCred, montant: cout.total, division: (prog && prog.division_id) || '', type: 'actif', journal: 'OD', _auto: 'acquisition_parcelle_' + mode, parcelle_id: p.id, created_at: today() });
  if (res.verrou) return { ok: false, verrou: res.verrou, ecriture: res.ecriture || null };
  return { ok: true, ecriture: res.ecriture };
}
/* ── Solde de la contrepartie en nature (convention avec les propriétaires) ──
   Dû = composante « nature » du coût d'acquisition (viabilisation due aux propriétaires : l'opérateur reçoit des lots et n'en remet pas) ; chaque exécution solde le compte 4xx dédié.
   Viabilisation réalisée : D 4xx / C 706.
   Brouillons, idempotents par règlement ; exercice clos ou pièce visée refusés. */
/* Règlements d'une parcelle : table dédiée (une ligne par règlement) + anciens règlements encore dans la parcelle (repli, sans doublon). */
function fonContrepRegs(p) {
  var tab = (DATA.contreparties_fonciers || []).filter(function (r) { return r.parcelle_id === p.id; }), ids = {};
  tab.forEach(function (r) { ids[r.id] = 1; });
  return tab.concat((p.contrep_reglements || []).filter(function (r) { return !ids[r.id]; }).map(function (r) { return Object.assign({ legacy: true, parcelle_id: p.id }, r); }));
}
function fonContrepEtat(p) {
  var du = fonCoutAcquisition(p).nature, regle = fonContrepRegs(p).reduce(function (s, r) { return s + (parseFloat(r.montant) || 0); }, 0);
  return { du: du, regle: regle, reste: Math.round((du - regle) * 100) / 100 };
}
function _fonCompteContrepNature() { return cptDefautSouple('terrain_contrepartie_nature', '') || cptDefautSouple('terrain_contrepartie', ''); }
async function fonContrepRegler(p, o) {
  var N = function (v) { return parseFloat(v) || 0; }, et = fonContrepEtat(p), mt = Math.round(N(o.montant)), mode = fonTraitementCompta(p);
  if (et.du <= 0) return { erreur: 'Aucune contrepartie en nature sur cette parcelle.' };
  if (!mode) return { erreur: 'Traitement comptable de la parcelle requis (stock ou immobilisation).' };
  if (!o.date) return { erreur: 'Date requise.' };
  if (mt <= 0) return { erreur: 'Montant invalide.' };
  if (mt > et.reste + 0.5) return { erreur: 'Montant supérieur au reste dû (' + fmtF(et.reste) + ' FCFA).' };
  var cNat = _fonCompteContrepNature(); if (!cNat) return { erreur: 'Compte « contrepartie en nature » non paramétré (Paramètres › Comptes par défaut).' };
    var regId = uid(), n = fonContrepRegs(p).reduce(function (m, r) { var k = parseInt(String(r.piece || '').split('-').pop(), 10); return isNaN(k) ? m : Math.max(m, k); }, 0) + 1, ref = 'CTP-' + (p.ref || p.id) + '-' + n, lib = 'Viabilisation réalisée' + ' — contrepartie convention ' + (p.ref || p.id), lignes = [];
  try {
    lignes.push(_fonLigne(cNat, 'D', mt, 'Solde contrepartie en nature — ' + lib));
    lignes.push(_fonLigne(fonCompteConforme('contrep_produit_viab', '706'), 'C', mt, 'Prestation de viabilisation — ' + lib));
  } catch (e) { return { erreur: 'Compte non conforme ou non paramétré : ' + (e && e.message || e) }; }
  var prog = (DATA.programmes || []).find(function (x) { return x.id === p.programme_id; });
  var res = await _fonPoserEcriture('ecr_contrep_' + regId, { ref: ref, date: o.date, piece: o.piece || ref, libelle: lib, lignes: lignes, compte_debit: cNat, compte_credit: lignes[1].compte,
    montant: mt, division: (prog && prog.division_id) || '', type: 'actif', journal: 'OD', _auto: 'contrepartie_nature_viab', parcelle_id: p.id, source: 'foncier', created_at: today() });
  if (res.verrou) return { erreur: 'Écriture refusée : ' + res.verrou + '.' };
  /* Une ligne par règlement dans sa propre table : deux postes ne s'écrasent plus (la parcelle n'est plus réécrite). */
  var reg = { id: regId, parcelle_id: p.id, date: o.date, type: 'viab', montant: mt, piece: ref, ecriture_id: 'ecr_contrep_' + regId, created_at: today() };
  if (!DATA.contreparties_fonciers) DATA.contreparties_fonciers = [];
  DATA.contreparties_fonciers.push(reg);
  await dbPut('contreparties_fonciers', reg); if (typeof syncToSupabase === 'function') syncToSupabase('pi_contreparties_fonciers', reg);
  return { ok: true, ecriture: res.ecriture, reste: fonContrepEtat(p).reste };
}
async function fonContrepAnnuler(p, regId) {
  var r = fonContrepRegs(p).filter(function (x) { return x.id === regId; })[0]; if (!r) return { erreur: 'Règlement introuvable.' };
  if (!r.legacy && typeof userPeutSurStore === 'function' && !userPeutSurStore('contreparties_fonciers', 's')) return { erreur: 'Votre profil ne permet pas de supprimer ce règlement (administrateur ou manager requis).' };
  var x = await _fonRetirerEcriture('ecr_contrep_' + regId); if (x.verrou) return { erreur: 'Annulation refusée : ' + x.verrou + '.' };
  if (r.legacy) {   /* ancien règlement encore dans la parcelle */
    p.contrep_reglements = (p.contrep_reglements || []).filter(function (y) { return y.id !== regId; });
    await dbPut('parcelles', p); if (typeof syncToSupabase === 'function') syncToSupabase('pi_parcelles', p);
  } else {
    await deleteRecord('contreparties_fonciers', regId, { skipIntegrity: true });
    DATA.contreparties_fonciers = (DATA.contreparties_fonciers || []).filter(function (y) { return y.id !== regId; });
  }
  return { ok: true };
}
function parcContrepRendre() {
  var el = document.getElementById('parc-contrep-solde'); if (!el) return;
  var p = APP.editingId ? (DATA.parcelles || []).filter(function (x) { return x.id === APP.editingId; })[0] : null;
  if (!p || fonContrepEtat(p).du <= 0) { el.innerHTML = '<div style="font-size:11px;color:var(--blanc-dim);">Solde de la contrepartie : enregistrez d\'abord la parcelle avec sa contrepartie en nature.</div>'; return; }
  var et = fonContrepEtat(p);
  el.innerHTML = '<div style="font-size:12px;margin-bottom:6px;"><b>Solde de la contrepartie en nature</b> — dû ' + fmtF(et.du) + ' · exécuté ' + fmtF(et.regle) + ' · <b style="color:var(--or);">reste ' + fmtF(et.reste) + ' FCFA</b></div>'
    + fonContrepRegs(p).map(function (r) { return '<div style="font-size:11.5px;display:flex;gap:8px;align-items:center;">' + escHtml(r.date) + ' · ' + 'Viabilisation' + ' · ' + fmtF(r.montant) + ' · ' + escHtml(r.piece)
      + ' <button class="btn btn-secondary btn-sm" onclick="parcContrepAnnuler(\'' + escHtml(r.id) + '\')">✕</button></div>'; }).join('')
    + (et.reste > 0 ? '<button class="btn btn-primary btn-sm" style="margin-top:6px;" onclick="parcContrepOuvrir()">➕ Constater l\'exécution</button>' : '');
}
function parcContrepOuvrir() {
  var p = (DATA.parcelles || []).filter(function (x) { return x.id === APP.editingId; })[0]; if (!p) return;
  var el = document.getElementById('modal-contrep');
  if (!el) { el = document.createElement('div'); el.className = 'modal-overlay'; el.id = 'modal-contrep'; document.body.appendChild(el); }
  var et = fonContrepEtat(p), fg = function (l, c) { return '<div class="form-group"><label style="font-size:11px;">' + l + '</label>' + c + '</div>'; };
  el.innerHTML = '<div class="modal"><div class="modal-header"><h3>🤝 Viabilisation réalisée (contrepartie)</h3><button class="btn btn-secondary btn-icon" onclick="closeModal(\'modal-contrep\')">✕</button></div><div class="modal-body">'
    + fg('Date', '<input type="date" class="form-control" id="ctp-date" value="' + today() + '">')
    + fg('Montant (FCFA) — reste dû ' + fmtF(et.reste), '<input type="number" class="form-control" id="ctp-mt" min="1" value="' + et.reste + '">')
    + fg('Référence (PV de réception, bordereau de remise)', '<input type="text" class="form-control" id="ctp-piece">')
    + '</div><div class="modal-footer"><button class="btn btn-secondary" onclick="closeModal(\'modal-contrep\')">Annuler</button><button class="btn btn-primary" onclick="parcContrepEnregistrer()">Enregistrer</button></div></div>';
  el.classList.add('open');
}
async function parcContrepEnregistrer() {
  if (!exigerDroit('Comptabilite', 'v', 'le solde d\'une contrepartie en nature')) return;
  var g = function (i) { return (document.getElementById(i) || {}).value || ''; };
  var p = (DATA.parcelles || []).filter(function (x) { return x.id === APP.editingId; })[0]; if (!p) return;
  var r = await fonContrepRegler(p, { type: 'viab', date: g('ctp-date'), montant: g('ctp-mt'), piece: g('ctp-piece').trim() });
  if (r.erreur) { toast('⛔ ' + r.erreur, 'error', 7000); return; }
  closeModal('modal-contrep'); toast('Contrepartie constatée. Reste dû : ' + fmtF(r.reste) + ' FCFA.', 'success'); parcContrepRendre();
}
async function parcContrepAnnuler(regId) {
  var p = (DATA.parcelles || []).filter(function (x) { return x.id === APP.editingId; })[0]; if (!p) return;
  if (!confirm('Annuler ce règlement et supprimer son écriture ?')) return;
  var r = await fonContrepAnnuler(p, regId); if (r.erreur) { toast('⛔ ' + r.erreur, 'error', 7000); return; }
  parcContrepRendre();
}
/* Sortie de la parcelle à la cession, au prorata de la superficie cédée. Retourne le montant sorti. */
async function comptabiliserSortieCessionParcelle(c) {
  var id = 'ecr_ces_sortie_parc_' + c.id;
  var p = (c.source_key && c.source_key.indexOf('parcelle:') === 0) ? (DATA.parcelles || []).find(function (x) { return x.id === c.source_key.slice(9); }) : null, mode = p ? fonTraitementCompta(p) : '';
  var opStk = p && p.operation_id ? (DATA.af_operations || []).find(function (x) { return x.id === p.operation_id; }) : null;
  if (!mode || (opStk && opStk.cout_revient_unitaire > 0)) { await _fonRetirerEcriture(id); return 0; }   /* opération à coût de revient unitaire : sortie déjà gérée par cesGenererEcriture */
  var sup = fonSuperficieStock(p), cedee = parseFloat(c.superficie) || 0, cout = fonCoutAcquisition(p).total;
  /* Sorties déjà passées pour les AUTRES cessions (nettes des annulations) et surface cédée cumulée :
     la dernière cession solde exactement le coût (pas de résidu d'arrondi) ; le cumul ne dépasse jamais le coût. */
  var _dejaSorti = (DATA.ecritures || []).reduce(function (s, e) {
    if (e.parcelle_id !== p.id || e.cession_id === c.id) return s;
    var m = parseFloat(e.montant) || 0;
    return s + (/^sortie_parcelle_/.test(e._auto || '') ? m : e._auto === 'annul_sortie_parcelle' ? -m : 0);
  }, 0);
  var _supAutres = (DATA.cessions_foncieres || []).reduce(function (s, x) {
    return s + (x.id !== c.id && x.source_key === 'parcelle:' + p.id && fonCessionActive(x) ? (parseFloat(x.superficie) || 0) : 0);
  }, 0);
  var _actives = (DATA.cessions_foncieres || []).filter(function (x) { return x.source_key === 'parcelle:' + p.id && fonCessionActive(x); }), _derniere = _actives[_actives.length - 1];
  var _reste = Math.max(0, cout - _dejaSorti), montant = 0;
  if (sup > 0 && cedee > 0 && cout > 0) montant = (_derniere && _derniere.id === c.id && _supAutres + cedee >= sup - 0.005) ? _reste : Math.round(cout * Math.min(1, cedee / sup));
  if (montant <= 0) { await _fonRetirerEcriture(id); return 0; }
  var d, k, lib = 'Sortie de parcelle ' + (p.ref || p.id) + ' (' + cedee + ' m² sur ' + sup + ') — ' + (c.acquereur || '');
  if (mode === 'immobilisation') { d = fonCompteConforme('cession_vnc'); k = fonCompteConforme('parcelle_immo'); }
  else { d = fonCompteConforme('terrain_variation'); k = fonCompteConforme('terrain_stock'); }
  var res = await _fonPoserEcriture(id, { ref: 'SORT-' + (c.dossier || c.id), date: fonDateEcriture(c.date), piece: 'CESSION', libelle: lib,
    lignes: [_fonLigne(d, 'D', montant, lib), _fonLigne(k, 'C', montant, lib)], compte_debit: d, compte_credit: k, montant: montant, type: 'actif', journal: 'OD',
    _auto: 'sortie_parcelle_' + mode, cession_id: c.id, parcelle_id: p.id, source: 'cession_fonciere', created_at: today() });
  if (res.verrou) toast('Sortie de parcelle non modifiée : ' + res.verrou + '. Passez une écriture corrective.', 'warning', 7000);
  return montant;
}
/* Annule la sortie d'une cession résiliée (contre-passation : l'écriture d'origine est conservée). */
async function contrepasserSortieCessionParcelle(c) {
  var orig = (DATA.ecritures || []).find(function (e) { return e.id === 'ecr_ces_sortie_parc_' + c.id; }); if (!orig) return null;
  var id = 'ecr_ces_sortie_parc_annul_' + c.id; if ((DATA.ecritures || []).some(function (e) { return e.id === id; })) return null;
  var e = { id: id, ref: 'ANNUL-' + orig.ref, date: today(), piece: 'RESIL-' + (c.dossier || c.id), libelle: 'Résiliation — annulation ' + orig.libelle,
    lignes: (orig.lignes || []).map(function (l) { return _fonLigne(l.compte, l.sens === 'D' ? 'C' : 'D', l.montant, 'Annulation — ' + (l.libelle || '')); }),
    compte_debit: orig.compte_credit, compte_credit: orig.compte_debit, montant: orig.montant, type: 'actif', journal: 'OD', _auto: 'annul_sortie_parcelle', cession_id: c.id, parcelle_id: orig.parcelle_id, created_at: today() };
  DATA.ecritures.push(e); await dbPut('ecritures', e); if (typeof syncToSupabase === 'function') syncToSupabase('pi_ecritures', e);
  return e;
}
async function backfillAcquisitionsParcelles() {
  var cibles = (DATA.parcelles || []).filter(function (p) { return fonTraitementCompta(p) && fonCoutAcquisition(p).total > 0 && !(DATA.ecritures || []).some(function (e) { return e.id === 'ecr_acq_parcelle_' + p.id; }); });
  if (!cibles.length) { toast('Aucune acquisition de parcelle à comptabiliser.', 'success'); return; }
  if (!confirm(cibles.length + " acquisition(s) de parcelle à comptabiliser (immobilisation ou stock, selon le traitement choisi). Continuer ?")) return;
  var n = 0, ko = 0;
  for (var i = 0; i < cibles.length; i++) { try { var r = await comptabiliserAcquisitionParcelle(cibles[i]); if (r.ok && r.ecriture) { n++; if (cibles[i].compta_erreur) { delete cibles[i].compta_erreur; await dbPut('parcelles', cibles[i]); if (typeof syncToSupabase === 'function') syncToSupabase('pi_parcelles', cibles[i]); } } else ko++; } catch (e) { ko++; break; } }
  if (typeof buildBalance === 'function') buildBalance();
  toast(n + ' acquisition(s) comptabilisée(s)' + (ko ? ' · ' + ko + ' non traitée(s) (compte non paramétré ou période verrouillée)' : '') + '.', ko ? 'warning' : 'success');
}

/* Produit de cession d'une parcelle : 82x (produit de cession d'immobilisation) si le terrain est une immobilisation, 70x (vente) si c'est un stock.
   Compte dédié si paramétré, sinon le compte générique, dont la classe est contrôlée dès que la parcelle a un traitement comptable. */
function fonCompteProduitCession(c) {
  var p = (c.source_key && c.source_key.indexOf('parcelle:') === 0) ? (DATA.parcelles || []).find(function (x) { return x.id === c.source_key.slice(9); }) : null, mode = p ? fonTraitementCompta(p) : '';
  if (!mode) return requireCompteDefaut('cession_produit');
  var cle = mode === 'immobilisation' ? 'cession_produit_immo' : 'cession_produit_stock', cd = (DATA.params && DATA.params.comptes_defaut) || {};
  if (cd[cle]) return fonCompteConforme(cle);
  var code = requireCompteDefaut('cession_produit'), r = FON_COMPTA_CLASSES[cle];
  if (String(code).indexOf(r[0]) !== 0) { toast('⚠️ Compte « ' + code + ' » non conforme pour « ' + r[1] + ' » : renseignez « ' + (cle === 'cession_produit_immo' ? 'Cession d\'immobilisation — Produit' : 'Cession de stock — Produit') + ' » dans Paramètres › Comptes par défaut.', 'error', 8000); throw new Error('COMPTE_NON_CONFORME:' + cle); }
  return code;
}
