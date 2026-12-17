/* Foncier — valeurs vénales par zone (barème annuel de l'État) et plus-value latente des parcelles.
   INFORMATION UNIQUEMENT : rien n'est comptabilisé. Au bilan SYSCOHADA, un terrain reste au coût (immobilisation 22x ou stock 3x) ;
   une baisse de valeur relève d'une dépréciation (29x / 39x), à valider avec l'expert-comptable.
   VERSIONNEMENT : un barème n'est jamais écrasé ni supprimé. Toute correction crée une nouvelle version (motif obligatoire) ; l'ancienne passe « remplacée ».
   Une version porte : acte officiel (source), référence, date d'effet, motif. Annuler la version en vigueur rétablit la précédente. Lignes anciennes sans version = version 1.
   Table cloud : supabase/foncier_valeurs_venales.sql. Store local : valeurs_venales_fonciers.
   Chargé par <script src> avant le script principal ; dépendances résolues à l'appel (DATA, dbPut, toast, parcelleValeurPatrimoniale…). */

function fonVvNorm(s) { return String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim(); }
/* Historique complet (toutes versions). */
function fonVvListe() { return (DATA.valeurs_venales_fonciers || []).filter(function (r) { return r && !r._deleted; }); }
function fonVvStatut(r) { return r.statut || 'en_vigueur'; }
function fonVvNumero(r) { return parseInt(r.version, 10) || 1; }
/* Versions en vigueur seulement : une par (commune, zone, année). */
function fonVvActives() { return fonVvListe().filter(function (r) { return fonVvStatut(r) === 'en_vigueur'; }); }
function fonVvMemeCle(r, c, z, an) { return fonVvNorm(r.commune) === fonVvNorm(c) && fonVvNorm(r.zone) === fonVvNorm(z) && parseInt(r.annee, 10) === an; }
/* Dernière valeur publiée pour (commune, zone) à l'année donnée ou avant. Aucune zone renseignée = aucune estimation (jamais de zone devinée). */
function fonVvTrouver(commune, zone, annee) {
  var c = fonVvNorm(commune), z = fonVvNorm(zone), an = parseInt(annee, 10) || new Date().getFullYear();
  if (!c || !z) return null;
  var l = fonVvActives().filter(function (r) { return fonVvNorm(r.commune) === c && fonVvNorm(r.zone) === z && (parseInt(r.annee, 10) || 0) <= an; });
  l.sort(function (a, b) { return (parseInt(b.annee, 10) || 0) - (parseInt(a.annee, 10) || 0); });
  return l[0] || null;
}
/* Valeur vénale d'une parcelle (quote-part du promoteur) et plus-value latente par rapport au coût porté au patrimoine. */
function fonVvParcelle(p, annee) {
  if (!p) return null;
  var r = fonVvTrouver(p.commune, p.zone_venale, annee); if (!r) return null;
  var sup = parcelleSuperficiePropre(p), m2 = parseFloat(r.valeur_m2) || 0;
  if (!(sup > 0) || !(m2 > 0)) return null;
  var valeur = Math.round(m2 * sup), cout = parcelleValeurPatrimoniale(p);
  return { ref: r, annee: parseInt(r.annee, 10), valeur_m2: m2, superficie: sup, valeur: valeur, cout: cout, ecart: valeur - cout,
    pct: cout > 0 ? Math.round((valeur - cout) / cout * 1000) / 10 : null,
    /* Une baisse sous le coût n'est PAS comptabilisée : signal pour l'expert-comptable (dépréciation 29x / 39x). */
    sous_cout: cout > 0 && valeur < cout };
}
function fonVvEtat(annee) {
  var lignes = [], tot = { cout: 0, valeur: 0, nb: 0, sans: 0 };
  (DATA.parcelles || []).filter(function (p) { return !p.fusionnee_dans && !p.decoupee_dans; }).forEach(function (p) {
    var v = fonVvParcelle(p, annee);
    if (!v) { tot.sans++; return; }
    lignes.push({ p: p, v: v }); tot.cout += v.cout; tot.valeur += v.valeur; tot.nb++;
  });
  tot.ecart = tot.valeur - tot.cout;
  return { lignes: lignes, total: tot };
}
/* Enregistre un barème. Si une version en vigueur existe déjà pour (commune, zone, année), crée la version suivante (motif obligatoire) ;
   l'ancienne est conservée, marquée « remplacée ». Rien n'est jamais écrasé. */
async function fonVvEnregistrer(o) {
  var N = function (v) { return parseFloat(String(v == null ? '' : v).replace(/\s/g, '').replace(',', '.')) || 0; };
  var commune = String(o.commune || '').trim(), zone = String(o.zone || '').trim(), an = parseInt(o.annee, 10), m2 = N(o.valeur_m2);
  if (!commune || !zone) return { erreur: 'Commune et zone obligatoires.' };
  if (!(an >= 1900 && an <= 2099)) return { erreur: 'Année invalide.' };
  if (!(m2 > 0)) return { erreur: 'Valeur au m² invalide (supérieure à 0).' };
  var effet = String(o.date_effet || '').trim() || (an + '-01-01');
  if (isNaN(Date.parse(effet))) return { erreur: 'Date d\'effet invalide.' };
  if (!DATA.valeurs_venales_fonciers) DATA.valeurs_venales_fonciers = [];
  var motif = String(o.motif || '').trim(), source = String(o.source || '').trim(), reference = String(o.reference || '').trim();
  var actuelle = fonVvActives().filter(function (r) { return fonVvMemeCle(r, commune, zone, an); })[0];
  var toutes = fonVvListe().filter(function (r) { return fonVvMemeCle(r, commune, zone, an); });
  if (actuelle) {
    if (!motif) return { erreur: 'Un barème existe déjà pour ' + commune + ' / ' + zone + ' en ' + an + ' (version ' + fonVvNumero(actuelle) + ') : indiquez le motif de la nouvelle version.' };
    if (parseFloat(actuelle.valeur_m2) === m2 && String(actuelle.source || '') === source && String(actuelle.reference || '') === reference && (actuelle.date_effet || an + '-01-01') === effet)
      return { erreur: 'Identique à la version en vigueur : rien à enregistrer.' };
  }
  var version = toutes.reduce(function (m, r) { return Math.max(m, fonVvNumero(r)); }, 0) + 1;
  var rec = { id: uid(), created_at: today(), commune: commune, zone: zone, annee: an, valeur_m2: m2, source: source, reference: reference, date_effet: effet, version: version, statut: 'en_vigueur', motif: motif };
  if (actuelle) { actuelle.statut = 'remplace'; actuelle.remplace_par = rec.id; actuelle.remplace_le = today(); await dbPut('valeurs_venales_fonciers', actuelle); if (typeof syncToSupabase === 'function') syncToSupabase('pi_valeurs_venales_fonciers', actuelle); }
  DATA.valeurs_venales_fonciers.push(rec);
  await dbPut('valeurs_venales_fonciers', rec);
  if (typeof syncToSupabase === 'function') syncToSupabase('pi_valeurs_venales_fonciers', rec);
  return { ok: true, rec: rec, version: version, remplace: actuelle ? actuelle.id : '' };
}
/* Annule la version en vigueur (erreur de saisie, acte abrogé) : motif obligatoire ; la version précédente est rétablie. */
async function fonVvAnnuler(id, motif) {
  var r = (DATA.valeurs_venales_fonciers || []).filter(function (x) { return x.id === id; })[0];
  if (!r) return { erreur: 'Barème introuvable.' };
  if (fonVvStatut(r) !== 'en_vigueur') return { erreur: 'Seule la version en vigueur peut être annulée.' };
  if (!String(motif || '').trim()) return { erreur: 'Motif d\'annulation obligatoire.' };
  r.statut = 'annule'; r.annule_le = today(); r.motif_annulation = String(motif).trim();
  var prec = fonVvListe().filter(function (x) { return x.remplace_par === id; })[0];
  if (prec) { prec.statut = 'en_vigueur'; delete prec.remplace_par; delete prec.remplace_le; await dbPut('valeurs_venales_fonciers', prec); if (typeof syncToSupabase === 'function') syncToSupabase('pi_valeurs_venales_fonciers', prec); }
  await dbPut('valeurs_venales_fonciers', r); if (typeof syncToSupabase === 'function') syncToSupabase('pi_valeurs_venales_fonciers', r);
  return { ok: true, retablie: prec ? prec.id : '' };
}
/* Import : une ligne par valeur « commune ; zone ; année ; valeur au m² ; source » (séparateur ; tabulation ou |). Aucune ligne n'est écrite si l'une est invalide. */
function fonVvAnalyserImport(texte, sourceDefaut) {
  var ok = [], erreurs = [], vus = {}; /* colonnes : commune ; zone ; année ; valeur au m² ; acte (source) ; date d'effet (optionnelle) */
  String(texte || '').split(/\r?\n/).forEach(function (ligne, i) {
    if (!ligne.trim()) return;
    var c = ligne.split(/[;\t|]/).map(function (x) { return x.trim(); });
    if (i === 0 && /commune/i.test(c[0]) && isNaN(parseInt(c[2], 10))) return;   /* en-tête */
    var an = parseInt(c[2], 10), m2 = parseFloat(String(c[3] || '').replace(/\s/g, '').replace(',', '.'));
    if (!c[0] || !c[1] || !(an >= 1900 && an <= 2099) || !(m2 > 0)) { erreurs.push('Ligne ' + (i + 1) + ' : commune, zone, année (AAAA) et valeur au m² obligatoires.'); return; }
    var cle = fonVvNorm(c[0]) + '|' + fonVvNorm(c[1]) + '|' + an;
    if (vus[cle]) { erreurs.push('Ligne ' + (i + 1) + ' : doublon dans le fichier (' + c[0] + ' / ' + c[1] + ' / ' + an + ').'); return; }
    vus[cle] = 1; ok.push({ commune: c[0], zone: c[1], annee: an, valeur_m2: m2, source: c[4] || sourceDefaut || '', date_effet: c[5] || '' });
  });
  return { ok: ok, erreurs: erreurs };
}
async function fonVvImporter(texte, sourceDefaut) {
  var a = fonVvAnalyserImport(texte, sourceDefaut);
  if (a.erreurs.length || !a.ok.length) return { erreurs: a.erreurs.length ? a.erreurs : ['Aucune ligne à importer.'], ajoutes: 0, maj: 0, inchanges: 0 };
  var ajoutes = 0, maj = 0, inchanges = 0;
  for (var i = 0; i < a.ok.length; i++) {
    var x = a.ok[i], ex = fonVvActives().filter(function (r) { return fonVvMemeCle(r, x.commune, x.zone, x.annee); })[0];
    var r = await fonVvEnregistrer(Object.assign({}, x, { motif: ex ? 'Import du ' + today() : '' }));
    if (r.erreur && /Identique/.test(r.erreur)) { inchanges++; continue; }
    if (r.erreur) return { erreurs: [r.erreur], ajoutes: ajoutes, maj: maj, inchanges: inchanges };
    if (ex) maj++; else ajoutes++;
  }
  return { erreurs: [], ajoutes: ajoutes, maj: maj, inchanges: inchanges };
}

/* ── Interface ── */
var _fonVvAnnee = null, _fonVvEdit = '';
function fonVvOuvrir() {
  _fonVvAnnee = _fonVvAnnee || new Date().getFullYear(); _fonVvEdit = '';
  var el = document.getElementById('modal-vv');
  if (!el) { el = document.createElement('div'); el.className = 'modal-overlay'; el.id = 'modal-vv'; document.body.appendChild(el); }
  el.classList.add('open'); fonVvRendre();
}
function fonVvRendre() {
  var el = document.getElementById('modal-vv'); if (!el) return;
  var E = escHtml, an = _fonVvAnnee, liste = fonVvListe().slice().sort(function (a, b) { return (parseInt(b.annee, 10) - parseInt(a.annee, 10)) || String(a.commune).localeCompare(String(b.commune)) || String(a.zone).localeCompare(String(b.zone)) || (fonVvNumero(b) - fonVvNumero(a)); });
  var ed = _fonVvEdit ? liste.filter(function (r) { return r.id === _fonVvEdit; })[0] : null, st = fonVvEtat(an), t = st.total;
  var fg = function (l, c) { return '<div class="form-group"><label style="font-size:11px;">' + l + '</label>' + c + '</div>'; };
  var inp = function (id, v, ex) { return '<input class="form-control" id="' + id + '" value="' + E(v == null ? '' : v) + '" ' + (ex || '') + '>'; };
  el.innerHTML = '<div class="modal" style="max-width:980px;"><div class="modal-header"><h3>📈 Valeurs vénales par zone</h3><button class="btn btn-secondary btn-icon" onclick="closeModal(\'modal-vv\')">✕</button></div><div class="modal-body">'
    + '<div style="font-size:11.5px;color:var(--blanc-dim);margin-bottom:8px;">Barème annuel publié par l\'État, <b>versionné</b> : une correction crée une nouvelle version (motif obligatoire), l\'ancienne reste consultable. L\'acte officiel est obligatoire. <b>Information uniquement</b> : rien n\'est comptabilisé, les terrains restent au coût au bilan (une baisse sous le coût est signalée pour dépréciation, à valider avec l\'expert-comptable).</div>'
    + '<div class="form-grid">' + fg('Commune *', inp('vv-commune', ed && ed.commune)) + fg('Zone / quartier *', inp('vv-zone', ed && ed.zone)) + fg('Année *', inp('vv-annee', ed ? ed.annee : an, 'type="number" min="1900" max="2099"'))
    + fg('Valeur (FCFA / m²) *', inp('vv-m2', ed && ed.valeur_m2, 'type="number" min="1"')) + fg('Acte officiel (arrêté, texte) *', inp('vv-source', ed && ed.source)) + fg('Date d\'effet', inp('vv-effet', ed && ed.date_effet, 'type="date"')) + fg('Motif (obligatoire pour une nouvelle version)', inp('vv-motif', '')) + fg('Référence / lien', inp('vv-ref', ed && ed.reference)) + '</div>'
    + '<div style="margin:6px 0 12px;"><button class="btn btn-primary btn-sm" onclick="fonVvSauver()">' + (ed ? 'Enregistrer comme nouvelle version' : '➕ Ajouter') + '</button>' + (ed ? ' <button class="btn btn-secondary btn-sm" onclick="_fonVvEdit=\'\';fonVvRendre()">Annuler</button>' : '') + '</div>'
    + '<div style="margin-bottom:8px;"><button class="btn btn-secondary btn-sm" onclick="fonOnvfOuvrir()">🌍 Comparer au référentiel national</button></div>'
    + '<details style="margin-bottom:12px;"><summary style="cursor:pointer;font-size:12px;">📥 Importer le barème (une ligne : commune ; zone ; année ; valeur au m² ; acte officiel ; date d\'effet facultative)</summary>'
    + '<textarea id="vv-import" class="form-control" rows="5" placeholder="Grand-Lahou ; Centre ; 2026 ; 15000 ; Arrêté n° …"></textarea><button class="btn btn-secondary btn-sm" style="margin-top:6px;" onclick="fonVvImportUI()">Importer</button></details>'
    + '<div style="font-size:12px;font-weight:700;margin:4px 0;">Barème enregistré (' + liste.length + ')</div>'
    + '<div style="max-height:190px;overflow:auto;"><table style="width:100%;font-size:12px;"><thead><tr><th style="text-align:left;">Commune</th><th style="text-align:left;">Zone</th><th>Année</th><th style="text-align:right;">FCFA/m²</th><th>Version</th><th style="text-align:left;">Acte</th><th></th></tr></thead><tbody>'
    + (liste.length ? liste.map(function (r) { var st = fonVvStatut(r), actif = st === 'en_vigueur', gris = actif ? '' : ' style="color:var(--blanc-dim);text-decoration:line-through;"';
      return '<tr' + gris + '><td>' + E(r.commune) + '</td><td>' + E(r.zone) + '</td><td style="text-align:center;">' + E(r.annee) + '</td><td style="text-align:right;">' + fmtF(r.valeur_m2) + '</td>'
        + '<td style="text-align:center;">v' + fonVvNumero(r) + (actif ? '' : ' <i>' + (st === 'remplace' ? 'remplacée' : 'annulée') + '</i>') + '</td>'
        + '<td>' + (r.source || r.reference ? E(r.source || '') + (r.reference ? ' · ' + E(r.reference) : '') : '<span style="color:#e55;">⚠ sans acte</span>') + (r.motif ? ' <span style="color:var(--blanc-dim);">— ' + E(r.motif) + '</span>' : '') + '</td>'
        + '<td style="white-space:nowrap;">' + (actif ? '<button class="btn btn-secondary btn-sm" title="Nouvelle version" onclick="_fonVvEdit=\'' + E(r.id) + '\';fonVvRendre()">✎</button> <button class="btn btn-secondary btn-sm" title="Annuler cette version" onclick="fonVvAnnulerUI(\'' + E(r.id) + '\')">✕</button>' : '') + '</td></tr>'; }).join('') : '<tr><td colspan="7" style="color:var(--blanc-dim);padding:8px;">Aucune valeur saisie.</td></tr>')
    + '</tbody></table></div>'
    + '<div style="display:flex;align-items:center;gap:10px;margin:14px 0 4px;"><div style="font-size:12px;font-weight:700;">Plus-values latentes des parcelles à l\'année</div><input class="form-control" type="number" style="width:90px;" value="' + E(an) + '" onchange="_fonVvAnnee=parseInt(this.value,10)||_fonVvAnnee;fonVvRendre()"></div>'
    + '<div style="max-height:220px;overflow:auto;"><table style="width:100%;font-size:12px;"><thead><tr><th style="text-align:left;">Parcelle</th><th style="text-align:left;">Zone</th><th style="text-align:right;">Coût porté</th><th style="text-align:right;">Valeur vénale</th><th style="text-align:right;">Écart</th></tr></thead><tbody>'
    + (st.lignes.length ? st.lignes.map(function (x) { return '<tr><td>' + E(x.p.ref || x.p.id) + '</td><td>' + E(x.p.commune || '') + ' / ' + E(x.p.zone_venale || '') + ' <span style="color:var(--blanc-dim);">(' + x.v.annee + ')</span></td><td style="text-align:right;">' + fmtF(x.v.cout) + '</td><td style="text-align:right;">' + fmtF(x.v.valeur) + '</td><td style="text-align:right;color:' + (x.v.ecart >= 0 ? '#2a9d5c' : '#e55') + ';">' + (x.v.ecart >= 0 ? '+' : '−') + fmtF(Math.abs(x.v.ecart)) + (x.v.pct != null ? ' (' + x.v.pct + ' %)' : '') + (x.v.sous_cout ? ' ⚠ sous le coût' : '') + '</td></tr>'; }).join('') : '<tr><td colspan="5" style="color:var(--blanc-dim);padding:8px;">Aucune parcelle avec zone et valeur vénale correspondantes.</td></tr>')
    + '</tbody>' + (st.lignes.length ? '<tfoot><tr style="font-weight:700;"><td colspan="2">Total (' + t.nb + ' parcelle(s))</td><td style="text-align:right;">' + fmtF(t.cout) + '</td><td style="text-align:right;">' + fmtF(t.valeur) + '</td><td style="text-align:right;">' + (t.ecart >= 0 ? '+' : '−') + fmtF(Math.abs(t.ecart)) + '</td></tr></tfoot>' : '') + '</table></div>'
    + (t.sans ? '<div style="font-size:11px;color:var(--blanc-dim);margin-top:6px;">' + t.sans + ' parcelle(s) sans estimation : zone non renseignée sur la fiche, ou aucune valeur publiée pour cette zone.</div>' : '')
    + '</div></div>';
}
async function fonVvSauver() {
  if (!exigerDroit('Foncier', _fonVvEdit ? 'm' : 'c', 'une valeur vénale')) return;
  var g = function (i) { return (document.getElementById(i) || {}).value || ''; };
  if (!g('vv-source').trim() && !g('vv-ref').trim()) { toast('⛔ Acte officiel obligatoire (arrêté, texte ou lien).', 'error', 6000); return; }
  var r = await fonVvEnregistrer({ commune: g('vv-commune'), zone: g('vv-zone'), annee: g('vv-annee'), valeur_m2: g('vv-m2'), source: g('vv-source'), reference: g('vv-ref'), date_effet: g('vv-effet'), motif: g('vv-motif') });
  if (r.erreur) { toast('⛔ ' + r.erreur, 'error', 8000); return; }
  _fonVvAnnee = r.rec.annee; _fonVvEdit = ''; toast('Barème enregistré (version ' + r.version + ').', 'success'); fonVvRendre();
}
async function fonVvAnnulerUI(id) {
  if (!exigerDroit('Foncier', 's', 'une valeur vénale')) return;
  var m = prompt('Motif d\'annulation de cette version (obligatoire) :'); if (m === null) return;
  var r = await fonVvAnnuler(id, m); if (r.erreur) { toast('⛔ ' + r.erreur, 'error', 6000); return; }
  toast(r.retablie ? 'Version annulée, version précédente rétablie.' : 'Version annulée.', 'success'); fonVvRendre();
}
async function fonVvImportUI() {
  if (!exigerDroit('Foncier', 'c', 'des valeurs vénales')) return;
  var txt = (document.getElementById('vv-import') || {}).value || '', a = fonVvAnalyserImport(txt, '');
  if (!a.erreurs.length && a.ok.some(function (x) { return !x.source; })) { toast('⛔ Import refusé : l\'acte officiel (5e colonne) est obligatoire sur chaque ligne.', 'error', 9000); return; }
  var r = await fonVvImporter(txt);
  if (r.erreurs.length) { toast('⛔ Import refusé (rien n\'est écrit) : ' + r.erreurs.slice(0, 3).join(' · '), 'error', 9000); return; }
  toast(r.ajoutes + ' ajoutée(s), ' + r.maj + ' nouvelle(s) version(s), ' + r.inchanges + ' inchangée(s).', 'success'); fonVvRendre();
}
/* Fiche parcelle : estimation d'après le barème de la zone saisie. */
function fonVvFicheMaj() {
  var box = document.getElementById('parc-vv-info'); if (!box) return;
  var g = function (i) { return (document.getElementById(i) || {}).value || ''; };
  var p = { commune: g('parc-commune'), zone_venale: g('parc-zone-venale'), superficie: parseFloat(g('parc-sf-totale')) || 0,
    cout_total: parseFloat(g('parc-cout-total')) || 0, copropriete: (APP.editingId && (DATA.parcelles || []).filter(function (x) { return x.id === APP.editingId; })[0] || {}).copropriete };
  var v = fonVvParcelle(p);
  box.innerHTML = !p.zone_venale ? '<span style="font-size:11px;color:var(--blanc-dim);">Indiquez la zone du barème pour estimer la valeur vénale.</span>'
    : !v ? '<span style="font-size:11px;color:var(--blanc-dim);">Aucune valeur vénale publiée pour « ' + escHtml(p.commune) + ' / ' + escHtml(p.zone_venale) + ' » (Foncier › 📈 Valeurs vénales).</span>'
    : '<span style="font-size:11.5px;">Valeur vénale ' + v.annee + ' : <b>' + fmtF(v.valeur) + ' F</b> (' + fmtF(v.valeur_m2) + ' F/m² × ' + fmtF(v.superficie) + ' m²) · <button type="button" class="btn btn-secondary btn-sm" onclick="fonVvAppliquer()">Appliquer comme valeur estimée</button></span>';
}
function fonVvAppliquer() {
  var g = function (i) { return (document.getElementById(i) || {}).value || ''; };
  var v = fonVvParcelle({ commune: g('parc-commune'), zone_venale: g('parc-zone-venale'), superficie: parseFloat(g('parc-sf-totale')) || 0, copropriete: (APP.editingId && (DATA.parcelles || []).filter(function (x) { return x.id === APP.editingId; })[0] || {}).copropriete });
  if (!v) return;
  document.getElementById('parc-valeur-actuelle').value = v.valeur;
  if (typeof updateParcelleFinSummary === 'function') updateParcelleFinSummary();
}
