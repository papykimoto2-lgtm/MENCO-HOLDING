/* Foncier — dépréciation des terrains à la clôture (SYSCOHADA).
   Règle : un terrain reste au coût ; si sa valeur vénale (barème de l'État, foncier-valeurs-venales.js) est inférieure à sa valeur comptable
   nette à la date de clôture, on constate une dépréciation (immobilisation : D 69x / C 29x ; stock : D 69x / C 39x). Si la valeur remonte, reprise
   (D 29x|39x / C 79x) dans la limite de la dépréciation déjà constatée. Jamais de réévaluation à la hausse au-delà du coût.
   Base : coût comptabilisé − sorties nettes à la clôture ; valeur vénale = valeur au m² de la zone × surface restante détenue.
   Une écriture par parcelle et par exercice (id déterministe ecr_deprec_<parcelle>_<année>, idempotente) ; pièce visée ou exercice clos jamais modifiés.
   Comptes : Paramètres › Comptes par défaut (deprec_terrain_immo 29x, deprec_terrain_stock 39x, deprec_dotation 69x, deprec_reprise 79x), classe contrôlée.
   Les numéros de sous-comptes et le seuil de comptabilisation sont à valider par l'expert-comptable. Dépend de foncier-compta.js et foncier-valeurs-venales.js. */

var FON_DEP_AUTO = /^(reprise_)?depreciation_parcelle_(immobilisation|stock)$/;
function fonDepIdEcriture(pid, annee) { return 'ecr_deprec_' + pid + '_' + annee; }
/* Dépréciation cumulée constatée à la clôture (dotations − reprises dont celles d'un apport ou d'une cession, hors la pièce de clôture de l'exercice). */
function fonDepExistante(pid, annee) {
  return (DATA.ecritures || []).reduce(function (s, e) {
    if (e.parcelle_id !== pid || !FON_DEP_AUTO.test(e._auto || '') || String(e.date || '') > annee + '-12-31' || e.id === fonDepIdEcriture(pid, annee)) return s;
    var m = parseFloat(e.montant) || 0; return s + (/^reprise_/.test(e._auto) ? -m : m);
  }, 0);
}
function fonDepCalculer(p, annee) {
  var mode = fonTraitementCompta(p), fin = annee + '-12-31', r = { p: p, mode: mode, annee: annee, statut: '', delta: 0, sens: '' };
  if (!mode) { r.statut = 'sans_traitement'; return r; }
  var acq = (DATA.ecritures || []).filter(function (e) { return e.id === 'ecr_acq_parcelle_' + p.id; })[0];
  if (!acq || String(acq.date || '') > fin) { r.statut = 'sans_acquisition'; return r; }
  var cout = parseFloat(acq.montant) || 0;
  var sortis = (DATA.ecritures || []).reduce(function (s, e) {
    if (e.parcelle_id !== p.id || String(e.date || '') > fin) return s;
    var m = parseFloat(e.montant) || 0;
    return s + (/^sortie_parcelle_/.test(e._auto || '') ? m : e._auto === 'annul_sortie_parcelle' ? -m : 0);
  }, 0);
  var cedee = (DATA.cessions_foncieres || []).reduce(function (s, c) {
    return s + (c.source_key === 'parcelle:' + p.id && fonCessionActive(c) && String(c.date || '') <= fin ? (parseFloat(c.superficie) || 0) : 0);
  }, 0);
  var ap = (typeof fonApportDeParcelle === 'function') ? fonApportDeParcelle(p.id) : null;
  if (ap && String(ap.date || '') <= fin) cedee = fonSuperficieStock(p);   /* terrain apporté au capital : plus rien à déprécier */
  var surface = Math.max(0, fonSuperficieStock(p) - cedee), vnc = Math.max(0, cout - sortis);
  var vv = fonVvTrouver(p.commune, p.zone_venale, annee), m2 = vv ? parseFloat(vv.valeur_m2) || 0 : 0;
  Object.assign(r, { cout: cout, sortis: sortis, vnc: vnc, surface: surface, vv: vv, m2: m2, existante: Math.round(fonDepExistante(p.id, annee)) });
  r.ecriture = (DATA.ecritures || []).filter(function (e) { return e.id === fonDepIdEcriture(p.id, annee); })[0] || null;
  if (surface <= 0 || vnc <= 0) { r.cible = 0; }
  else if (!vv || !(m2 > 0)) { r.statut = 'non_evaluee'; return r; }
  else { r.valeur = Math.round(m2 * surface); r.cible = Math.min(vnc, Math.max(0, Math.round(vnc - r.valeur))); }
  var delta = r.cible - r.existante;
  if (delta < 0) delta = -Math.min(-delta, r.existante);   /* reprise plafonnée à la dépréciation déjà constatée */
  r.delta = delta; r.sens = delta > 0 ? 'dotation' : delta < 0 ? 'reprise' : '';
  var attendu = r.sens ? Math.abs(delta) : 0, posee = r.ecriture ? (parseFloat(r.ecriture.montant) || 0) : 0, memeSens = !r.ecriture || (r.ecriture._auto.indexOf('reprise_') === 0) === (r.sens === 'reprise');
  r.statut = (attendu === posee && (memeSens || !attendu)) ? 'a_jour' : 'a_comptabiliser';
  return r;
}
function fonDepEtat(annee) {
  return (DATA.parcelles || []).filter(function (p) { return !p.fusionnee_dans && !p.decoupee_dans && fonTraitementCompta(p); }).map(function (p) { return fonDepCalculer(p, annee); });
}
function fonDepNonTraitees(annee) { return fonDepEtat(annee).filter(function (x) { return x.statut === 'a_comptabiliser'; }); }
/* Pose, remplace ou retire l'écriture de dépréciation d'une parcelle pour l'exercice. */
async function fonDepComptabiliser(p, annee) {
  var x = fonDepCalculer(p, annee);
  if (x.statut === 'sans_traitement' || x.statut === 'sans_acquisition' || x.statut === 'non_evaluee') return { ok: false, raison: x.statut };
  var id = fonDepIdEcriture(p.id, annee);
  if (!x.sens) { var rr = await _fonRetirerEcriture(id); return rr.verrou ? { ok: false, verrou: true } : { ok: true, ecriture: null }; }
  var immo = x.mode === 'immobilisation', montant = Math.abs(x.delta), lib = (x.sens === 'dotation' ? 'Dépréciation' : 'Reprise de dépréciation') + ' terrain ' + (p.ref || p.id) + ' — clôture ' + annee;
  var cDep = fonCompteConforme(immo ? 'deprec_terrain_immo' : 'deprec_terrain_stock'), cCh = fonCompteConforme(x.sens === 'dotation' ? 'deprec_dotation' : 'deprec_reprise');
  var lignes = x.sens === 'dotation' ? [_fonLigne(cCh, 'D', montant, lib), _fonLigne(cDep, 'C', montant, lib)] : [_fonLigne(cDep, 'D', montant, lib), _fonLigne(cCh, 'C', montant, lib)];
  var prog = (DATA.programmes || []).find(function (g) { return g.id === p.programme_id; });
  var res = await _fonPoserEcriture(id, { ref: 'DEP-' + (p.ref || p.id) + '-' + annee, date: annee + '-12-31', piece: 'DEP-' + annee, libelle: lib, lignes: lignes,
    compte_debit: lignes[0].compte, compte_credit: lignes[1].compte, montant: montant, division: (prog && prog.division_id) || '', type: 'actif', journal: 'OD',
    _auto: (x.sens === 'reprise' ? 'reprise_' : '') + 'depreciation_parcelle_' + x.mode, parcelle_id: p.id, exercice: annee, vv_id: x.vv ? x.vv.id : '', vv_version: x.vv ? (parseInt(x.vv.version, 10) || 1) : 0, vv_acte: x.vv ? (x.vv.source || x.vv.reference || '') : '', created_at: today() });
  if (res.verrou) return { ok: false, verrou: res.verrou };
  return { ok: true, ecriture: res.ecriture, sens: x.sens, montant: montant };
}

/* ── Interface ── */
var _fonDepAnnee = null;
function fonDepOuvrir() {
  _fonDepAnnee = _fonDepAnnee || new Date().getFullYear();
  var el = document.getElementById('modal-dep');
  if (!el) { el = document.createElement('div'); el.className = 'modal-overlay'; el.id = 'modal-dep'; document.body.appendChild(el); }
  el.classList.add('open'); fonDepRendre();
}
function fonDepRendre() {
  var el = document.getElementById('modal-dep'); if (!el) return;
  var E = escHtml, an = _fonDepAnnee, etat = fonDepEtat(an), a = etat.filter(function (x) { return x.statut === 'a_comptabiliser'; });
  var lib = { a_jour: 'À jour', non_evaluee: 'Sans valeur vénale (zone ou barème manquant)', sans_acquisition: 'Acquisition non comptabilisée' };
  el.innerHTML = '<div class="modal" style="max-width:1000px;"><div class="modal-header"><h3>📉 Dépréciation des terrains — clôture ' + E(an) + '</h3><button class="btn btn-secondary btn-icon" onclick="closeModal(\'modal-dep\')">✕</button></div><div class="modal-body">'
    + '<div style="font-size:11.5px;color:var(--blanc-dim);margin-bottom:8px;">Un terrain reste au coût. Si sa valeur vénale (barème de l\'État, zone de la parcelle) est inférieure à sa valeur comptable nette au 31/12/' + E(an) + ', une dépréciation est proposée (29x immobilisation, 39x stock). Une hausse de valeur ne réévalue jamais au-dessus du coût : elle ne fait que reprendre une dépréciation passée. Écritures en brouillon, à viser. <b>Règles et sous-comptes à valider avec l\'expert-comptable.</b></div>'
    + '<div style="display:flex;align-items:center;gap:10px;margin-bottom:8px;"><label style="font-size:12px;">Exercice</label><input class="form-control" type="number" style="width:90px;" value="' + E(an) + '" onchange="_fonDepAnnee=parseInt(this.value,10)||_fonDepAnnee;fonDepRendre()"></div>'
    + '<div style="max-height:340px;overflow:auto;"><table style="width:100%;font-size:12px;"><thead><tr><th></th><th style="text-align:left;">Parcelle</th><th style="text-align:left;">Traitement</th><th style="text-align:right;">Valeur comptable nette</th><th style="text-align:right;">Valeur vénale</th><th style="text-align:right;">Déjà constaté</th><th style="text-align:right;">À constater</th><th style="text-align:left;">État</th></tr></thead><tbody>'
    + (etat.length ? etat.map(function (x) {
      var aF = x.statut === 'a_comptabiliser';
      return '<tr><td>' + (aF ? '<input type="checkbox" class="dep-sel" data-id="' + E(x.p.id) + '" checked>' : '') + '</td><td>' + E(x.p.ref || x.p.id) + '</td><td>' + E(x.mode) + '</td><td style="text-align:right;">' + (x.vnc != null ? fmtF(x.vnc) : '—') + '</td><td style="text-align:right;">' + (x.valeur != null ? fmtF(x.valeur) : '—') + '</td><td style="text-align:right;">' + (x.existante != null ? fmtF(x.existante) : '—') + '</td>'
        + '<td style="text-align:right;font-weight:600;color:' + (x.sens === 'dotation' ? '#e55' : '#2a9d5c') + ';">' + (x.sens ? (x.sens === 'dotation' ? 'Dotation ' : 'Reprise ') + fmtF(Math.abs(x.delta)) : '—') + '</td><td>' + (aF ? 'À comptabiliser' : E(lib[x.statut] || x.statut)) + '</td></tr>'; }).join('')
      : '<tr><td colspan="8" style="padding:10px;color:var(--blanc-dim);">Aucune parcelle avec traitement comptable (immobilisation ou stock).</td></tr>')
    + '</tbody></table></div>'
    + '<div style="margin-top:10px;"><button class="btn btn-primary btn-sm" ' + (a.length ? '' : 'disabled') + ' onclick="fonDepAppliquerUI()">Comptabiliser la sélection (' + a.length + ')</button></div>'
    + '</div></div>';
}
async function fonDepAppliquerUI() {
  if (!exigerDroit('Comptabilite', 'c', 'les dépréciations de terrains')) return;
  var ids = [].slice.call(document.querySelectorAll('#modal-dep .dep-sel:checked')).map(function (i) { return i.getAttribute('data-id'); });
  if (!ids.length) { toast('Aucune parcelle sélectionnée.', 'warning'); return; }
  var ok = 0, ko = [];
  for (var i = 0; i < ids.length; i++) {
    var p = (DATA.parcelles || []).filter(function (x) { return x.id === ids[i]; })[0]; if (!p) continue;
    try { var r = await fonDepComptabiliser(p, _fonDepAnnee); if (r.ok) ok++; else ko.push((p.ref || p.id) + (r.verrou ? ' (période verrouillée)' : '')); }
    catch (e) { ko.push((p.ref || p.id) + ' (compte non paramétré ou non conforme)'); break; }
  }
  if (typeof buildBalance === 'function') buildBalance();
  toast(ok + ' écriture(s) de dépréciation passée(s)' + (ko.length ? ' · refusée(s) : ' + ko.join(', ') : '') + '.', ko.length ? 'warning' : 'success', 8000);
  fonDepRendre();
}
