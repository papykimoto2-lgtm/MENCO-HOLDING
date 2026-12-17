/* Foncier — apport d'un terrain au capital d'une société (apport en nature, SYSCOHADA).
   Opération en deux temps comptables, une écriture par temps, toutes en brouillon à viser (id déterministe, idempotentes) :
   • chez l'APPORTEUR (division de la parcelle) : reprise de la dépréciation éventuelle (D 29x|39x / C 79x), sortie du terrain à sa valeur nette
     (immobilisation D 81x / C 22x ; stock D 603x / C 3x), puis titres reçus à la valeur d'apport (D 26x / C produit de cession 82x ou 70x) → plus-value = valeur d'apport − valeur nette ;
   • chez le BÉNÉFICIAIRE (si c'est une division du groupe) : D terrain à la valeur d'apport / C capital (nominal) et C prime d'apport 1052 (écart).
   Règles : valeur d'apport > 0 ; capital nominal ≤ valeur d'apport ; rapport du commissaire aux apports (référence) obligatoire ; apport de la totalité de la surface restante ;
   une seule opération active par parcelle. Après l'apport, la parcelle n'est plus cessible ni dépréciable chez l'apporteur.
   Non traité : droits d'enregistrement et fiscalité de l'apport, élimination des titres / capital en consolidation (saisie manuelle). Comptes et règles à valider par l'expert-comptable.
   Dépend de foncier-compta.js et foncier-depreciation.js. Table cloud : supabase/foncier_apports_capital.sql. Store local : apports_capital_fonciers. */

function fonApportsListe() { return (DATA.apports_capital_fonciers || []).filter(function (a) { return a && a.statut !== 'annule'; }); }
function fonApportDeParcelle(pid) { return fonApportsListe().filter(function (a) { return a.parcelle_id === pid; })[0] || null; }
/* Dépréciation cumulée constatée à la date (dotations − reprises). */
function fonApSoldeDep(pid, date) {
  return (DATA.ecritures || []).reduce(function (s, e) {
    if (e.parcelle_id !== pid || !FON_DEP_AUTO.test(e._auto || '') || String(e.date || '') > date) return s;
    var m = parseFloat(e.montant) || 0; return s + (/^reprise_/.test(e._auto) ? -m : m);
  }, 0);
}
/* Chiffres de l'opération : valeur nette, dépréciation à reprendre, plus-value chez l'apporteur, capital et prime. */
function fonApCalculer(p, o) {
  var N = function (v) { return Math.round(parseFloat(v) || 0); }, mode = fonTraitementCompta(p), date = o.date || today();
  var acq = (DATA.ecritures || []).filter(function (e) { return e.id === 'ecr_acq_parcelle_' + p.id; })[0];
  var cout = acq ? (parseFloat(acq.montant) || 0) : 0;
  var sortis = (DATA.ecritures || []).reduce(function (s, e) {
    if (e.parcelle_id !== p.id || String(e.date || '') > date) return s;
    var m = parseFloat(e.montant) || 0; return s + (/^sortie_parcelle_/.test(e._auto || '') ? m : e._auto === 'annul_sortie_parcelle' ? -m : 0);
  }, 0);
  var vnc = Math.max(0, Math.round(cout - sortis)), dep = Math.max(0, Math.round(fonApSoldeDep(p.id, date)));
  var V = N(o.valeur_apport), cap = N(o.capital_nominal), prime = V - cap, net = vnc - dep;
  return { mode: mode, cout: cout, vnc: vnc, dep: dep, net: net, valeur: V, capital: cap, prime: prime, plusvalue: V - net, acq: !!acq };
}
function fonApControler(p, o) {
  if (!p) return 'Parcelle introuvable.';
  if (!fonTraitementCompta(p)) return 'La parcelle doit avoir un traitement comptable (immobilisation ou stock).';
  if (fonApportDeParcelle(p.id) && fonApportDeParcelle(p.id).id !== o.id) return 'Un apport est déjà enregistré pour cette parcelle.';
  var c = fonApCalculer(p, o);
  if (!c.acq) return 'Acquisition de la parcelle non comptabilisée : enregistrez-la d\'abord.';
  if (c.vnc <= 0) return 'Parcelle entièrement sortie du patrimoine : rien à apporter.';
  if (!o.date || isNaN(Date.parse(o.date))) return 'Date de l\'apport invalide.';
  if (!(c.valeur > 0)) return 'Valeur d\'apport obligatoire (supérieure à 0).';
  if (!(c.capital > 0) || c.capital > c.valeur) return 'Capital nominal : supérieur à 0 et au plus égal à la valeur d\'apport (l\'écart est une prime d\'apport).';
  if (!String(o.rapport_ref || '').trim()) return 'Référence du rapport du commissaire aux apports obligatoire.';
  if (!(o.beneficiaire_division || String(o.beneficiaire_nom || '').trim())) return 'Société bénéficiaire obligatoire (division du groupe ou société tierce).';
  if (o.beneficiaire_division && (DATA.parcelles || []).some(function (x) { return x.id === p.id && (x.programme_id && ((DATA.programmes || []).filter(function (g) { return g.id === x.programme_id; })[0] || {}).division_id === o.beneficiaire_division); }))
    return 'La société bénéficiaire ne peut pas être la division qui détient déjà la parcelle.';
  return '';
}
function fonApLignes(p, o) {
  var c = fonApCalculer(p, o), lib = ' — apport au capital · parcelle ' + (p.ref || p.id), res = {};
  var cess = { source_key: 'parcelle:' + p.id }, immo = c.mode === 'immobilisation';
  if (c.dep > 0) { var cd = fonCompteConforme(immo ? 'deprec_terrain_immo' : 'deprec_terrain_stock'), cr = fonCompteConforme('deprec_reprise');
    res.reprise = { auto: 'reprise_depreciation_parcelle_' + c.mode, montant: c.dep, lignes: [_fonLigne(cd, 'D', c.dep, 'Reprise de dépréciation' + lib), _fonLigne(cr, 'C', c.dep, 'Reprise de dépréciation' + lib)] }; }
  var dS = immo ? fonCompteConforme('cession_vnc') : fonCompteConforme('terrain_variation'), kS = immo ? fonCompteConforme('parcelle_immo') : fonCompteConforme('terrain_stock');
  res.sortie = { auto: 'sortie_parcelle_' + c.mode, montant: c.vnc, lignes: [_fonLigne(dS, 'D', c.vnc, 'Sortie du terrain' + lib), _fonLigne(kS, 'C', c.vnc, 'Sortie du terrain' + lib)] };
  res.titres = { auto: 'apport_titres', montant: c.valeur, lignes: [_fonLigne(fonCompteConforme('apport_titres'), 'D', c.valeur, 'Titres reçus en rémunération de l\'apport' + lib), _fonLigne(fonCompteProduitCession(cess), 'C', c.valeur, 'Produit de l\'apport' + lib)] };
  if (o.beneficiaire_division) {
    var cCap = fonCompteConforme('apport_capital'), L = [];
    if (immo) L.push(_fonLigne(fonCompteConforme('parcelle_immo'), 'D', c.valeur, 'Terrain reçu en apport' + lib));
    else L.push(_fonLigne(fonCompteConforme('terrain_achat'), 'D', c.valeur, 'Terrain reçu en apport' + lib), _fonLigne(fonCompteConforme('terrain_stock'), 'D', c.valeur, 'Entrée en stock' + lib));
    L.push(_fonLigne(cCap, 'C', c.capital, 'Capital — apport en nature' + lib));
    if (c.prime > 0) L.push(_fonLigne(fonCompteConforme('apport_prime'), 'C', c.prime, 'Prime d\'apport' + lib));
    if (!immo) L.push(_fonLigne(fonCompteConforme('terrain_variation'), 'C', c.valeur, 'Variation de stock' + lib));
    res.recu = { auto: immo ? 'apport_reception_immo' : 'apport_reception_stk', montant: c.valeur, lignes: L };
  }
  return res;
}
async function fonApComptabiliser(o) {
  var p = (DATA.parcelles || []).filter(function (x) { return x.id === o.parcelle_id; })[0], err = fonApControler(p, o);
  if (err) return { erreur: err };
  var id = o.id || ('apport_' + uid()), prog = (DATA.programmes || []).filter(function (g) { return g.id === p.programme_id; })[0], divA = (prog && prog.division_id) || '', lib = 'Apport au capital — parcelle ' + (p.ref || p.id);
  var c = fonApCalculer(p, o), L; try { L = fonApLignes(p, o); } catch (e) { return { erreur: 'Compte non conforme ou non paramétré : ' + String(e && e.message || e) }; }
  var plan = [['reprise', 'ecr_apport_reprise_', divA], ['sortie', 'ecr_apport_sortie_', divA], ['titres', 'ecr_apport_titres_', divA], ['recu', 'ecr_apport_recu_', o.beneficiaire_division || '']], poses = [];
  for (var i = 0; i < plan.length; i++) {
    var x = L[plan[i][0]]; if (!x) continue;
    var eid = plan[i][1] + id, r = await _fonPoserEcriture(eid, { ref: 'APP-' + (p.ref || p.id) + '-' + plan[i][0], date: o.date, piece: 'APPORT-' + (o.rapport_ref || ''), libelle: lib, lignes: x.lignes,
      compte_debit: x.lignes[0].compte, compte_credit: x.lignes[x.lignes.length - 1].compte, montant: x.montant, division: plan[i][2], type: 'actif', journal: 'OD', _auto: x.auto, parcelle_id: p.id, source: 'apport_capital', apport_id: id, created_at: today() });
    if (r.verrou) { for (var j = 0; j < poses.length; j++) await _fonRetirerEcriture(poses[j]); return { erreur: 'Écriture refusée : ' + r.verrou + '. Rien n\'a été comptabilisé.' }; }
    poses.push(eid);
  }
  var rec = Object.assign({}, o, { id: id, statut: 'comptabilise', ecritures: poses, valeur_nette: c.net, plus_value: c.plusvalue, dep_reprise: c.dep, prime: c.prime, created_at: o.created_at || today() });
  if (!DATA.apports_capital_fonciers) DATA.apports_capital_fonciers = [];
  var k = DATA.apports_capital_fonciers.findIndex(function (a) { return a.id === id; }); if (k >= 0) DATA.apports_capital_fonciers[k] = rec; else DATA.apports_capital_fonciers.push(rec);
  await dbPut('apports_capital_fonciers', rec); if (typeof syncToSupabase === 'function') syncToSupabase('pi_apports_capital_fonciers', rec);
  p.apport_capital_id = id; await dbPut('parcelles', p); if (typeof syncToSupabase === 'function') syncToSupabase('pi_parcelles', p);
  return { ok: true, apport: rec, plusvalue: c.plusvalue };
}
/* Annulation : seulement si aucune écriture n'est visée ni dans un exercice clos ; sinon contre-passer à la main. */
async function fonApAnnuler(id) {
  var a = (DATA.apports_capital_fonciers || []).filter(function (x) { return x.id === id; })[0]; if (!a || a.statut === 'annule') return { erreur: 'Apport introuvable.' };
  var ecrs = (a.ecritures || []).map(function (e) { return (DATA.ecritures || []).filter(function (x) { return x.id === e; })[0]; }).filter(Boolean);
  var v = ecrs.some(function (e) { return ecrEstValidee(e); }) ? 'une écriture est visée' : ecrsVerrouillees(ecrs);
  if (v) return { erreur: 'Annulation refusée : ' + v + '. Passez des écritures de contre-passation.' };
  for (var i = 0; i < ecrs.length; i++) await _fonRetirerEcriture(ecrs[i].id);
  a.statut = 'annule'; a.annule_le = today(); await dbPut('apports_capital_fonciers', a); if (typeof syncToSupabase === 'function') syncToSupabase('pi_apports_capital_fonciers', a);
  var p = (DATA.parcelles || []).filter(function (x) { return x.id === a.parcelle_id; })[0];
  if (p && p.apport_capital_id === id) { delete p.apport_capital_id; await dbPut('parcelles', p); if (typeof syncToSupabase === 'function') syncToSupabase('pi_parcelles', p); }
  return { ok: true };
}

/* ── Interface ── */
function fonApOuvrir() {
  var el = document.getElementById('modal-apport');
  if (!el) { el = document.createElement('div'); el.className = 'modal-overlay'; el.id = 'modal-apport'; document.body.appendChild(el); }
  el.classList.add('open'); fonApRendre();
}
function fonApForm() {
  var g = function (i) { return (document.getElementById(i) || {}).value || ''; };
  return { parcelle_id: g('ap-parc'), date: g('ap-date') || today(), beneficiaire_division: g('ap-div'), beneficiaire_nom: g('ap-nom'), valeur_apport: g('ap-val'), capital_nominal: g('ap-cap'), rapport_ref: g('ap-rapport'), acte_ref: g('ap-acte') };
}
function fonApRendre() {
  var el = document.getElementById('modal-apport'); if (!el) return;
  var E = escHtml, keep = fonApForm(), parcs = (DATA.parcelles || []).filter(function (p) { return !p.fusionnee_dans && !p.decoupee_dans && fonTraitementCompta(p) && !fonApportDeParcelle(p.id); });
  var fg = function (l, c) { return '<div class="form-group"><label style="font-size:11px;">' + l + '</label>' + c + '</div>'; };
  var divs = '<option value="">— Société tierce (saisir le nom) —</option>' + (DATA.divisions || []).map(function (d) { return '<option value="' + E(d.id) + '"' + (keep.beneficiaire_division === d.id ? ' selected' : '') + '>' + E(d.nom) + '</option>'; }).join('');
  var p = parcs.filter(function (x) { return x.id === keep.parcelle_id; })[0], ap = fonApportsListe();
  el.innerHTML = '<div class="modal" style="max-width:960px;"><div class="modal-header"><h3>🏛 Apport d\'un terrain au capital d\'une société</h3><button class="btn btn-secondary btn-icon" onclick="closeModal(\'modal-apport\')">✕</button></div><div class="modal-body">'
    + '<div style="font-size:11.5px;color:var(--blanc-dim);margin-bottom:8px;">Apport en nature de la totalité de la surface restante. Le capital est libéré à hauteur du nominal ; l\'écart avec la valeur d\'apport est une prime d\'apport. La valeur d\'apport est celle retenue par le <b>commissaire aux apports</b>. Écritures en brouillon à viser. Fiscalité de l\'apport et élimination en consolidation : non traitées. <b>À valider avec l\'expert-comptable.</b></div>'
    + '<div class="form-grid">' + fg('Parcelle *', '<select class="form-control" id="ap-parc" onchange="fonApRendre()"><option value="">— Choisir —</option>' + parcs.map(function (x) { return '<option value="' + E(x.id) + '"' + (x.id === keep.parcelle_id ? ' selected' : '') + '>' + E((x.ref || x.id) + ' · ' + fonTraitementCompta(x)) + '</option>'; }).join('') + '</select>')
    + fg('Date de l\'apport *', '<input type="date" class="form-control" id="ap-date" value="' + E(keep.date || today()) + '" onchange="fonApRendre()">')
    + fg('Société bénéficiaire *', '<select class="form-control" id="ap-div" onchange="fonApRendre()">' + divs + '</select>')
    + fg('…ou nom de la société tierce', '<input class="form-control" id="ap-nom" value="' + E(keep.beneficiaire_nom) + '">')
    + fg('Valeur d\'apport (FCFA) *', '<input type="number" class="form-control" id="ap-val" min="1" value="' + E(keep.valeur_apport) + '" oninput="fonApApercu()">')
    + fg('Capital nominal libéré (FCFA) *', '<input type="number" class="form-control" id="ap-cap" min="1" value="' + E(keep.capital_nominal) + '" oninput="fonApApercu()">')
    + fg('Rapport du commissaire aux apports (référence) *', '<input class="form-control" id="ap-rapport" value="' + E(keep.rapport_ref) + '">')
    + fg('Acte d\'apport / AGE (référence)', '<input class="form-control" id="ap-acte" value="' + E(keep.acte_ref) + '">') + '</div>'
    + '<div id="ap-apercu" style="margin:10px 0;font-size:12px;"></div>'
    + '<button class="btn btn-primary btn-sm" onclick="fonApEnregistrerUI()">Comptabiliser l\'apport</button>'
    + '<div style="font-size:12px;font-weight:700;margin:16px 0 4px;">Apports enregistrés (' + ap.length + ')</div>'
    + '<table style="width:100%;font-size:12px;"><tbody>' + (ap.length ? ap.map(function (a) { var pp = (DATA.parcelles || []).filter(function (x) { return x.id === a.parcelle_id; })[0] || {};
      return '<tr><td>' + E(a.date) + '</td><td>' + E(pp.ref || a.parcelle_id) + '</td><td>' + E(a.beneficiaire_division ? (typeof _nomDivision === 'function' ? _nomDivision(a.beneficiaire_division) : a.beneficiaire_division) : a.beneficiaire_nom) + '</td><td style="text-align:right;">' + fmtF(a.valeur_apport) + '</td><td style="text-align:right;">plus-value ' + fmtF(a.plus_value || 0) + '</td><td><button class="btn btn-secondary btn-sm" onclick="fonApAnnulerUI(\'' + E(a.id) + '\')">Annuler</button></td></tr>'; }).join('') : '<tr><td style="color:var(--blanc-dim);padding:6px;">Aucun apport.</td></tr>') + '</tbody></table>'
    + '</div></div>';
  fonApApercu();
}
function fonApApercu() {
  var box = document.getElementById('ap-apercu'); if (!box) return;
  var o = fonApForm(), p = (DATA.parcelles || []).filter(function (x) { return x.id === o.parcelle_id; })[0]; if (!p) { box.innerHTML = ''; return; }
  var c = fonApCalculer(p, o), E = fmtF;
  box.innerHTML = '<div style="border:1px solid var(--bord);border-radius:6px;padding:8px;">Valeur nette comptable : <b>' + E(c.net) + '</b> (coût net ' + E(c.vnc) + (c.dep ? ' − dépréciation ' + E(c.dep) : '') + ') · Valeur d\'apport : <b>' + E(c.valeur) + '</b> · Capital : <b>' + E(c.capital) + '</b> · Prime d\'apport : <b>' + E(Math.max(0, c.prime)) + '</b><br>'
    + 'Plus-value chez l\'apporteur : <b style="color:' + (c.plusvalue >= 0 ? '#2a9d5c' : '#e55') + ';">' + (c.plusvalue >= 0 ? '+' : '−') + E(Math.abs(c.plusvalue)) + '</b>' + (c.prime < 0 ? ' <span style="color:#e55;">· capital supérieur à la valeur d\'apport : refusé</span>' : '') + '</div>';
}
async function fonApEnregistrerUI() {
  if (!exigerDroit('Comptabilite', 'c', 'un apport au capital')) return;
  var r = await fonApComptabiliser(fonApForm());
  if (r.erreur) { toast('⛔ ' + r.erreur, 'error', 9000); return; }
  if (typeof buildBalance === 'function') buildBalance();
  toast('Apport comptabilisé (brouillons à viser). Plus-value : ' + fmtF(r.plusvalue) + ' FCFA.', 'success', 8000); fonApRendre();
}
async function fonApAnnulerUI(id) {
  if (!exigerDroit('Comptabilite', 's', 'un apport au capital')) return;
  if (!confirm('Annuler cet apport et supprimer ses écritures ?')) return;
  var r = await fonApAnnuler(id); if (r.erreur) { toast('⛔ ' + r.erreur, 'error', 9000); return; }
  fonApRendre();
}
