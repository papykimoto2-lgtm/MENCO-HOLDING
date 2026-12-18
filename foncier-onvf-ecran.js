/* Foncier — écran ONVF (Observatoire des valeurs foncières) : référentiel, observations de marché, paramètres, estimation.
   SERVEUR FAIT FOI : les tables ONVF ne passent PAS par la synchro locale de l'ERP (IndexedDB). Chaque action est un appel direct, avec le jeton du personnel :
   les contrôles (statuts, droits par rôle, validateur ≠ saisisseur, immutabilité, cohérence) sont ceux du serveur ; cet écran les reflète sans les remplacer.
   Serveur : observatoire_valeurs_foncieres.sql, observatoire_correctifs.sql, observatoire_parametres.sql (et observatoire_repli_zone.sql). Chargé après foncier-onvf-pont.js. */

var FON_ONVF_TABLES = { ref: 'pi_referentiel_valeurs_foncieres', obs: 'pi_observations_marche_foncier', par: 'pi_parametres_onvf' };
var FON_ONVF_NATURES = ['urbaine', 'periurbaine', 'rurale', 'agricole', 'industrielle', 'autre'];
var FON_ONVF_OBS_NATURES = { transaction_actee: 'Transaction actée', offre_annoncee: 'Offre annoncée', expertise: 'Expertise', adjudication: 'Adjudication' };
var FON_ONVF_LIBELLES = { brouillon: 'Brouillon', a_verifier: 'À vérifier', verifie: 'Vérifié', publie: 'Publié', expire: 'Expiré', rejete: 'Rejeté' };

/* Transitions proposées (le serveur reste juge : rôle, validateur ≠ saisisseur, pièces obligatoires). */
function fonOnvfActionsRef(statut) {
  return ({ brouillon: [{ to: 'a_verifier', l: 'Soumettre' }], a_verifier: [{ to: 'verifie', l: 'Vérifier' }, { to: 'brouillon', l: 'Renvoyer en brouillon' }],
    verifie: [{ to: 'publie', l: 'Publier' }, { to: 'expire', l: 'Expirer', motif: 'motif_expiration' }], publie: [{ to: 'expire', l: 'Expirer', motif: 'motif_expiration' }], expire: [] })[statut] || [];
}
function fonOnvfActionsObs(statut) {
  return ({ a_verifier: [{ to: 'verifie', l: 'Vérifier' }, { to: 'rejete', l: 'Rejeter', motif: 'motif_rejet' }], verifie: [{ to: 'rejete', l: 'Contester (rejeter)', motif: 'motif_rejet' }], rejete: [] })[statut] || [];
}
function fonOnvfModifiable(statut) { return statut === 'brouillon' || statut === 'a_verifier'; }
function fonOnvfSupprimable(statut) { return statut === 'brouillon' || statut === 'a_verifier'; }

var _FON_ONVF_NUM = function (v) { return parseFloat(String(v == null ? '' : v).replace(/\s/g, '').replace(',', '.')); };
/* Construit et contrôle une fiche de barème (mêmes règles que le serveur). */
function fonOnvfConstruireRef(f, statut) {
  var e = [], d = {}, T = function (k) { return String(f[k] == null ? '' : f[k]).trim(); }, v = _FON_ONVF_NUM(f.valeur_dgi_m2);
  ['code_zone', 'nom_zone', 'commune', 'localite', 'district', 'region', 'source', 'source_code', 'version_source', 'date_source', 'date_debut', 'date_fin', 'justificatif'].forEach(function (k) { if (T(k)) d[k] = T(k); });
  d.nature_zone = T('nature_zone'); d.unite = T('unite') || 'm2'; d.statut = statut || 'brouillon';
  if (!d.code_zone) e.push('Code de zone obligatoire.'); if (!d.nom_zone) e.push('Nom de zone obligatoire.'); if (!d.commune) e.push('Commune obligatoire.');
  if (FON_ONVF_NATURES.indexOf(d.nature_zone) < 0) e.push('Nature de zone invalide.');
  if (!(v > 0)) e.push('Valeur DGI au m² : nombre supérieur à 0.'); else d.valeur_dgi_m2 = v;
  if (d.statut === 'a_verifier') { ['source', 'version_source', 'date_source', 'date_debut'].forEach(function (k) { if (!d[k]) e.push('« ' + k.replace(/_/g, ' ') + ' » obligatoire pour soumettre.'); }); }
  ['date_source', 'date_debut', 'date_fin'].forEach(function (k) { if (d[k] && !/^\d{4}-\d{2}-\d{2}$/.test(d[k])) e.push('Date invalide : ' + k.replace(/_/g, ' ') + '.'); });
  if (d.date_debut && d.date_fin && d.date_fin < d.date_debut) e.push('Date de fin antérieure à la date de début.');
  return { data: d, erreurs: e };
}
/* Observation de marché : prix au m² calculé depuis total ÷ surface (jamais saisi à la main), aucune donnée personnelle. */
function fonOnvfConstruireObs(f) {
  var e = [], T = function (k) { return String(f[k] == null ? '' : f[k]).trim(); }, s = _FON_ONVF_NUM(f.surface_m2), t = _FON_ONVF_NUM(f.prix_total_fcfa), d = {};
  ['code_zone', 'source', 'justificatif', 'date_observation'].forEach(function (k) { if (T(k)) d[k] = T(k); });
  d.nature_observation = T('nature_observation') || 'transaction_actee'; d.statut_verification = 'a_verifier';
  if (!d.code_zone) e.push('Code de zone obligatoire.');
  if (!FON_ONVF_OBS_NATURES[d.nature_observation]) e.push('Nature d\'observation invalide.');
  if (!(s >= 1 && s <= 1e9)) e.push('Surface en m² : de 1 à 1 000 000 000.'); else d.surface_m2 = s;
  if (!(t > 0)) e.push('Prix total en FCFA : nombre supérieur à 0.'); else d.prix_total_fcfa = t;
  if (d.surface_m2 && d.prix_total_fcfa) { d.prix_m2_fcfa = Math.round(t / s * 100) / 100; if (d.prix_m2_fcfa < 1 || d.prix_m2_fcfa > 1e8) e.push('Prix au m² hors bornes plausibles.'); }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d.date_observation || '')) e.push('Date d\'observation obligatoire.');
  else if (d.date_observation > new Date().toISOString().slice(0, 10)) e.push('Date d\'observation dans le futur.');
  else if (d.date_observation < '1990-01-01') e.push('Date d\'observation antérieure à 1990.');
  return { data: d, erreurs: e };
}
function fonOnvfConstruireParam(f) {
  var e = [], N = _FON_ONVF_NUM, d = { code: 'seuil_comparables' }, T = function (k) { return String(f[k] == null ? '' : f[k]).trim(); };
  var mo = N(f.min_observations), pm = N(f.periode_mois), ec = T('ecart_max_pct') === '' ? null : N(f.ecart_max_pct), rp = T('repli_max_niveau') === '' ? null : N(f.repli_max_niveau);
  if (!(Number.isInteger(mo) && mo >= 3 && mo <= 50)) e.push('Observations minimales : entier de 3 à 50.'); else d.min_observations = mo;
  if (!(Number.isInteger(pm) && pm >= 6 && pm <= 60)) e.push('Période : entier de 6 à 60 mois.'); else d.periode_mois = pm;
  if (ec !== null) { if (!(ec >= 5 && ec <= 100)) e.push('Écart maximal : de 5 à 100 %.'); else d.ecart_max_pct = ec; }
  if (rp !== null) { if (!(Number.isInteger(rp) && rp >= 0 && rp <= 3)) e.push('Niveau de repli : de 0 à 3.'); else d.repli_max_niveau = rp; }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(T('date_effet'))) e.push('Date d\'effet obligatoire.'); else d.date_effet = T('date_effet');
  if (!T('motif')) e.push('Motif obligatoire.'); else d.motif = T('motif');
  if (!T('reference_decision')) e.push('Référence de la décision du comité obligatoire.'); else d.reference_decision = T('reference_decision');
  return { data: d, erreurs: e };
}

/* ── Accès serveur ── */
function fonOnvfMessage(status, corps) {
  if (status === 404) return 'Tables ONVF absentes : exécuter les SQL ONVF sur Supabase (docs/DEPLOIEMENT_FONCIER.md).';
  if (status === 401) return 'Session du personnel requise : reconnectez-vous.';
  var m = corps && (corps.message || corps.hint || corps.error) || '';
  if (status === 403 || /row-level security|permission denied/i.test(m)) return 'Action refusée : votre rôle n\'a pas ce droit (ou la session du personnel a expiré).';
  return m ? String(m) : 'Serveur indisponible (' + status + ').';
}
async function fonOnvfAppel(methode, chemin, corps) {
  if (typeof SB === 'undefined' || !SB || !SB.url) throw new Error('Serveur non configuré.');
  var ctrl = (typeof AbortController !== 'undefined') ? new AbortController() : null, tm = ctrl ? setTimeout(function () { ctrl.abort(); }, 25000) : null, r;
  var h = { 'apikey': SB.key, 'Authorization': 'Bearer ' + sbAuth(), 'Content-Type': 'application/json' };
  if (methode !== 'GET') h['Prefer'] = 'return=representation';
  try { r = await fetch(SB.url.replace(/\/+$/, '') + '/rest/v1/' + chemin, { method: methode, headers: h, body: corps === undefined ? undefined : JSON.stringify(corps), signal: ctrl ? ctrl.signal : undefined }); }
  catch (e) { throw new Error(e && e.name === 'AbortError' ? 'Délai dépassé (25 s) : réessayez.' : 'Serveur injoignable (hors ligne ?).'); } finally { if (tm) clearTimeout(tm); }
  var j = null; try { j = await r.json(); } catch (e) { j = null; }
  if (!r.ok) throw new Error(fonOnvfMessage(r.status, j));
  return j;
}
function fonOnvfListe(cle) {
  var ordre = cle === 'par' ? 'id.desc' : 'updated_at.desc';
  return fonOnvfAppel('GET', FON_ONVF_TABLES[cle] + '?select=id,data,updated_at&order=' + ordre + '&limit=300');
}
function fonOnvfCreer(cle, data) { return fonOnvfAppel('POST', FON_ONVF_TABLES[cle], { id: (typeof uid === 'function' ? uid() : String(Date.now())), data: data }); }
/* La fiche complète est renvoyée : le serveur restitue lui-même ses marques (auteur, dates) et refuse tout changement interdit. */
function fonOnvfMaj(cle, ligne, changements) { return fonOnvfAppel('PATCH', FON_ONVF_TABLES[cle] + '?id=eq.' + encodeURIComponent(ligne.id), { data: Object.assign({}, ligne.data, changements) }); }
function fonOnvfSupprimer(cle, id) { return fonOnvfAppel('DELETE', FON_ONVF_TABLES[cle] + '?id=eq.' + encodeURIComponent(id)); }
function fonOnvfEstimer(code, surface) { return fonOnvfAppel('POST', 'rpc/fc_valeur_fonciere_zone', { p_code_zone: code, p_surface_m2: surface }); }

/* ── Interface ── */
/* ── Import CSV du référentiel : TOUJOURS en brouillon, jamais publié ; chaque ligne passe les mêmes contrôles que la saisie ; doublons écartés ── */
var FON_ONVF_CSV_COLS = ['code_zone', 'nom_zone', 'nature_zone', 'commune', 'localite', 'district', 'region', 'valeur_dgi_m2', 'unite', 'source', 'source_code', 'version_source', 'date_source', 'date_debut', 'date_fin', 'justificatif'];
var FON_ONVF_CSV_MAX = 500;
function fonOnvfModeleCsv() { return '\ufeff' + FON_ONVF_CSV_COLS.join(';') + '\r\n'; }
/* Parseur CSV (séparateur ; , ou tabulation, guillemets, BOM). Retourne { lignes: [objets], erreur }. */
function fonOnvfParserCsv(texte) {
  var t = String(texte == null ? '' : texte).replace(/^\ufeff/, '');
  if (t.length > 2000000) return { lignes: [], erreur: 'Fichier trop volumineux (2 Mo maximum).' };
  var prem = t.split(/\r?\n/)[0] || '', sep = [';', '\t', ','].map(function (c) { return [c, prem.split(c).length]; }).sort(function (a, b) { return b[1] - a[1]; })[0][0];
  var rows = [], row = [], cur = '', q = false, i, c;
  for (i = 0; i < t.length; i++) {
    c = t.charAt(i);
    if (q) { if (c === '"') { if (t.charAt(i + 1) === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
    else if (c === '"') q = true;
    else if (c === sep) { row.push(cur); cur = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && t.charAt(i + 1) === '\n') i++; row.push(cur); cur = ''; if (row.some(function (x) { return x.trim() !== ''; })) rows.push(row); row = []; }
    else cur += c;
  }
  row.push(cur); if (row.some(function (x) { return x.trim() !== ''; })) rows.push(row);
  if (!rows.length) return { lignes: [], erreur: 'Fichier vide.' };
  var norm = function (x) { return String(x).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, ''); };
  var alias = { zone: 'nom_zone', nom: 'nom_zone', code: 'code_zone', nature: 'nature_zone', valeur: 'valeur_dgi_m2', valeur_dgi: 'valeur_dgi_m2', valeur_m2: 'valeur_dgi_m2', prix_m2: 'valeur_dgi_m2', version: 'version_source', acte: 'source', debut: 'date_debut', fin: 'date_fin' };
  var ent = rows[0].map(function (h) { var n = norm(h); return alias[n] || n; });
  if (ent.indexOf('code_zone') < 0 || ent.indexOf('valeur_dgi_m2') < 0) return { lignes: [], erreur: 'Colonnes obligatoires absentes : code_zone et valeur_dgi_m2 (voir le modèle).' };
  if (rows.length - 1 > FON_ONVF_CSV_MAX) return { lignes: [], erreur: 'Trop de lignes (' + (rows.length - 1) + ') : ' + FON_ONVF_CSV_MAX + ' au maximum par import.' };
  return { lignes: rows.slice(1).map(function (r) { var o = {}; ent.forEach(function (h, k) { if (FON_ONVF_CSV_COLS.indexOf(h) >= 0) o[h] = (r[k] || '').trim(); }); return o; }) };
}
/* Analyse sans écriture : valide / invalide / doublon (dans le fichier ou déjà au référentiel : même zone, même début, même version de source). */
function fonOnvfAnalyserImport(lignes, existants) {
  var cle = function (d) { return [d.code_zone, d.date_debut || '', d.version_source || ''].join('|').toLowerCase(); }, vus = {};
  (existants || []).forEach(function (l) { vus[cle(l.data || {})] = 'déjà au référentiel'; });
  return (lignes || []).map(function (f, i) {
    var r = fonOnvfConstruireRef(f, 'brouillon'), k = cle(r.data), dbl = r.erreurs.length ? '' : vus[k];
    if (!r.erreurs.length && !dbl) vus[k] = 'répété dans le fichier';
    return { n: i + 2, data: r.data, erreurs: r.erreurs, doublon: dbl || '' };
  });
}
async function fonOnvfImporterRef(analyse) {
  var ok = 0, ko = [];
  for (var i = 0; i < analyse.length; i++) {
    var a = analyse[i]; if (a.erreurs.length || a.doublon) continue;
    try { await fonOnvfCreer('ref', a.data); ok++; } catch (e) { ko.push('ligne ' + a.n + ' : ' + e.message); if (ko.length >= 3) break; }
  }
  return { importees: ok, echecs: ko };
}
var _fonOnvfImp = null;
function fonOnvfModeleTelecharger() {
  var b = new Blob([fonOnvfModeleCsv()], { type: 'text/csv;charset=utf-8' }), a = document.createElement('a');
  a.href = URL.createObjectURL(b); a.download = 'modele_referentiel_onvf.csv'; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}
function fonOnvfImportFichier(input) {
  var f = input.files && input.files[0]; if (!f) return;
  var rd = new FileReader();
  rd.onload = function () {
    var p = fonOnvfParserCsv(rd.result);
    _fonOnvfImp = p.erreur ? { erreur: p.erreur } : { analyse: fonOnvfAnalyserImport(p.lignes, _fonOnvfUi.lignes.ref) };
    fonOnvfEcranRendre();
  };
  rd.readAsText(f, 'utf-8');
}
function fonOnvfImportUI() {
  var I = _fonOnvfImp, E = escHtml;
  var base = '<div style="border:1px dashed var(--bordure,#999);border-radius:6px;padding:8px;margin:8px 0;"><b style="font-size:12px;">📥 Import CSV (brouillons)</b> '
    + '<button class="btn btn-secondary btn-sm" onclick="fonOnvfModeleTelecharger()">Modèle</button> <input type="file" accept=".csv,text/csv" onchange="fonOnvfImportFichier(this)" style="font-size:11px;">'
    + '<div style="font-size:11px;color:var(--blanc-dim);margin-top:4px;">Toutes les lignes entrent en <b>brouillon</b> : la vérification et la publication restent celles d\'un validateur. Aucune valeur n\'est publiée par l\'import.</div>';
  if (!I) return base + '</div>';
  if (I.erreur) return base + '<div style="color:#b00;font-size:12px;margin-top:6px;">⛔ ' + E(I.erreur) + '</div></div>';
  var A = I.analyse, bon = A.filter(function (a) { return !a.erreurs.length && !a.doublon; }).length, bad = A.filter(function (a) { return a.erreurs.length; }), dbl = A.filter(function (a) { return a.doublon; });
  return base + '<div style="font-size:12px;margin-top:6px;">' + A.length + ' ligne(s) : <b>' + bon + ' valide(s)</b>, ' + bad.length + ' invalide(s), ' + dbl.length + ' doublon(s).</div>'
    + (bad.length ? '<div style="font-size:11px;color:#b00;max-height:90px;overflow:auto;">' + bad.slice(0, 10).map(function (a) { return 'Ligne ' + a.n + ' : ' + E(a.erreurs.slice(0, 2).join(' ')); }).join('<br>') + (bad.length > 10 ? '<br>…' : '') + '</div>' : '')
    + (dbl.length ? '<div style="font-size:11px;color:var(--blanc-dim);">Doublons ignorés : ' + dbl.slice(0, 10).map(function (a) { return 'ligne ' + a.n + ' (' + E(a.doublon) + ')'; }).join(', ') + '</div>' : '')
    + (bon ? '<div style="margin-top:6px;"><button class="btn btn-primary btn-sm" onclick="fonOnvfImportConfirmer()">Importer ' + bon + ' ligne(s) en brouillon</button> <button class="btn btn-secondary btn-sm" onclick="_fonOnvfImp=null;fonOnvfEcranRendre()">Annuler</button></div>' : '') + '</div>';
}
async function fonOnvfImportConfirmer() {
  if (!exigerDroit('Foncier', 'c', 'le référentiel foncier') || !_fonOnvfImp || !_fonOnvfImp.analyse) return;
  var r = await fonOnvfImporterRef(_fonOnvfImp.analyse); _fonOnvfImp = null;
  if (typeof toast === 'function') toast(r.importees + ' ligne(s) importée(s) en brouillon.' + (r.echecs.length ? ' Arrêt : ' + r.echecs.join(' · ') : ''), r.echecs.length ? 'error' : 'success', 9000);
  await fonOnvfEcranCharger();
}

/* ── Tableau de bord : un seul appel serveur (onvf_tableau_de_bord), agrégats calculés dans PostgreSQL ── */
async function fonOnvfTableauBord() {
  try { var t = await fonOnvfAppel('POST', 'rpc/onvf_tableau_de_bord', {}); }
  catch (e) { if (/404|introuvable|not found|absente/i.test(e.message)) throw new Error('Fonction serveur absente : exécuter supabase/observatoire_tableau_bord.sql.'); throw e; }
  if (t && t.erreur) throw new Error(t.erreur === 'acces_personnel_requis' ? 'Droit de lecture foncier requis.' : String(t.erreur));
  if (!t || !t.referentiel || !t.observations || !Array.isArray(t.zones)) throw new Error('Réponse du serveur invalide.');
  return t;
}
function fonOnvfTdbRendre(t) {
  var E = escHtml, R = t.referentiel, O = t.observations, Z = t.zones_resume, P = t.parametres || {};
  var tuile = function (v, l, c) { return '<div style="flex:1;min-width:130px;border:1px solid var(--bordure,#444);border-radius:8px;padding:8px 10px;"><div style="font-size:22px;font-weight:700;' + (c ? 'color:' + c + ';' : '') + '">' + E(v) + '</div><div style="font-size:11px;color:var(--blanc-dim);">' + l + '</div></div>'; };
  var couleur = { critique: '#c0392b', attention: '#d98c00', info: '#2b7bd6' }, icone = { critique: '⛔', attention: '⚠', info: 'ℹ' };
  var al = (t.alertes || []).slice().sort(function (a, b) { return ['critique', 'attention', 'info'].indexOf(a.niveau) - ['critique', 'attention', 'info'].indexOf(b.niveau); });
  var etat = { pret: ['Prête', '#2e9e5b'], partiel: ['Partielle', '#d98c00'], aucun: ['Sans comparables', '#888'] };
  return '<div style="display:flex;gap:8px;flex-wrap:wrap;margin:8px 0;">'
    + tuile(R.publies, 'barèmes publiés', '#2e9e5b') + tuile(R.zones_publiees, 'zones publiées') + tuile(R.communes_publiees, 'communes couvertes')
    + tuile(O.transactions_retenues, 'transactions retenues (' + E(O.periode_mois) + ' mois)') + tuile(Z.pretes + ' / ' + Z.total, 'zones estimables (seuil ' + E(Z.seuil) + ')', Z.pretes ? '#2e9e5b' : '#888') + '</div>'
    + (al.length ? '<div style="margin:8px 0;">' + al.map(function (a) { return '<div style="font-size:12px;padding:4px 8px;margin-bottom:3px;border-left:4px solid ' + (couleur[a.niveau] || '#888') + ';background:rgba(128,128,128,.08);">' + (icone[a.niveau] || '') + ' <b>' + E(a.n) + '</b> · ' + E(a.message) + '</div>'; }).join('') + '</div>'
      : '<div style="font-size:12px;color:#2e9e5b;margin:8px 0;">✔ Aucune alerte.</div>')
    + '<div style="font-size:11.5px;color:var(--blanc-dim);margin:6px 0;">Seuil en vigueur : v' + E(P.version) + ' · ' + E(P.min_observations) + ' observations · ' + E(P.periode_mois) + ' mois' + (P.ecart_max_pct ? ' · ±' + E(P.ecart_max_pct) + ' %' : '') + (P.repli_max_niveau ? ' · repli niveau ' + E(P.repli_max_niveau) : '') + ' · décision : ' + E(P.reference_decision || '—') + '</div>'
    + '<div style="font-size:12px;margin:6px 0;"><b>Zones</b> — ' + E(Z.pretes) + ' prête(s), ' + E(Z.partielles) + ' partielle(s), ' + E(Z.sans_comparables) + ' sans comparables' + (Z.tronque ? ' · liste limitée à 200' : '') + '</div>'
    + '<div style="max-height:260px;overflow:auto;"><table style="width:100%;font-size:12px;"><thead><tr><th style="text-align:left;">Zone</th><th style="text-align:left;">Commune</th><th>Comparables</th><th>Manque</th><th>Réf. DGI</th><th>État</th></tr></thead><tbody>'
    + (t.zones.length ? t.zones.map(function (z) { var e = etat[z.etat] || ['?', '#888'], pc = Math.min(100, Math.round(100 * z.comparables / Math.max(1, Z.seuil)));
      return '<tr><td>' + E(z.code_zone) + (z.nom_zone ? ' — ' + E(z.nom_zone) : '') + '</td><td>' + E(z.commune || '') + '</td><td style="text-align:center;">' + E(z.comparables) + ' / ' + E(Z.seuil)
        + '<div style="height:4px;background:rgba(128,128,128,.25);border-radius:2px;"><div style="height:4px;width:' + pc + '%;background:' + e[1] + ';border-radius:2px;"></div></div></td><td style="text-align:center;">' + (z.manque || '—') + '</td><td style="text-align:center;">' + (z.reference_dgi ? '✔' : '—')
        + '</td><td style="text-align:center;color:' + e[1] + ';">' + e[0] + '</td></tr>'; }).join('') : '<tr><td colspan="6" style="text-align:center;color:var(--blanc-dim);">Aucune zone.</td></tr>')
    + '</tbody></table></div><div style="font-size:10.5px;color:var(--blanc-dim);margin-top:6px;">Généré le ' + E(t.genere_le || '') + '. Transactions actées vérifiées de la période du seuil ; le filtre d\'écart s\'applique à l\'estimation, pas ici.</div>';
}
async function fonOnvfTdbCharger() {
  _fonOnvfUi.tdb = null; _fonOnvfUi.tdbMsg = '⏳ Calcul du tableau de bord…'; fonOnvfEcranRendre();
  try { _fonOnvfUi.tdb = await fonOnvfTableauBord(); _fonOnvfUi.tdbMsg = ''; } catch (e) { _fonOnvfUi.tdbMsg = '⛔ ' + e.message; }
  fonOnvfEcranRendre();
}

var _fonOnvfUi = { onglet: 'ref', lignes: { ref: [], obs: [], par: [] }, edit: null, charge: false, msg: '', estim: null, tdb: null, tdbMsg: '' };
function fonOnvfEcranOuvrir() {
  var el = document.getElementById('modal-onvf-ecran');
  if (!el) { el = document.createElement('div'); el.className = 'modal-overlay'; el.id = 'modal-onvf-ecran'; document.body.appendChild(el); }
  el.classList.add('open'); _fonOnvfUi.edit = null; fonOnvfEcranCharger();
}
async function fonOnvfEcranCharger() {
  _fonOnvfUi.msg = '⏳ Lecture du serveur…'; fonOnvfEcranRendre();
  try { for (var k in FON_ONVF_TABLES) _fonOnvfUi.lignes[k] = await fonOnvfListe(k); _fonOnvfUi.msg = ''; _fonOnvfUi.charge = true; }
  catch (e) { _fonOnvfUi.msg = '⛔ ' + e.message; }
  if (_fonOnvfUi.onglet === 'tdb') { fonOnvfTdbCharger(); return; }
  fonOnvfEcranRendre();
}
function fonOnvfOnglet(o) { _fonOnvfUi.onglet = o; _fonOnvfUi.edit = null; if (o === 'tdb') { fonOnvfTdbCharger(); return; } fonOnvfEcranRendre(); }
function _fonOnvfChamp(l, id, v, ex) { return '<div class="form-group"><label style="font-size:11px;">' + l + '</label><input class="form-control" id="' + id + '" value="' + escHtml(v == null ? '' : v) + '" ' + (ex || '') + '></div>'; }
function _fonOnvfSel(l, id, opts, v) { return '<div class="form-group"><label style="font-size:11px;">' + l + '</label><select class="form-control" id="' + id + '">' + opts.map(function (o) { return '<option value="' + escHtml(o[0]) + '"' + (o[0] === v ? ' selected' : '') + '>' + escHtml(o[1]) + '</option>'; }).join('') + '</select></div>'; }
function _fonOnvfPuce(s) { var c = { publie: '#2e9e5b', verifie: '#2b7bd6', a_verifier: '#d98c00', brouillon: '#888', expire: '#888', rejete: '#d33' }[s] || '#888'; return '<span style="font-size:10.5px;padding:1px 7px;border-radius:9px;background:' + c + '22;color:' + c + ';font-weight:700;">' + (FON_ONVF_LIBELLES[s] || s) + '</span>'; }
function fonOnvfEcranRendre() {
  var el = document.getElementById('modal-onvf-ecran'); if (!el) return;
  var U = _fonOnvfUi, E = escHtml, o = U.onglet, F = function (v) { return typeof fmtF === 'function' ? fmtF(v) : String(v); };
  var onglet = function (k, l) { return '<button class="btn ' + (o === k ? 'btn-primary' : 'btn-secondary') + ' btn-sm" onclick="fonOnvfOnglet(\'' + k + '\')">' + l + '</button> '; };
  var corps = '';
  if (o === 'ref') {
    var ed = U.edit && U.edit.cle === 'ref' ? U.edit.ligne : null, dd = ed ? ed.data : {};
    corps = '<div style="font-size:11.5px;color:var(--blanc-dim);margin:6px 0;">Barème administratif (DGI). Parcours : brouillon → à vérifier → <b>vérifié</b> → <b>publié</b> ; la vérification et la publication sont faites par un <b>validateur différent</b> du saisisseur. Une version vérifiée ou publiée ne se modifie plus : créer une nouvelle version.</div>'
      + '<div class="form-grid">' + _fonOnvfChamp('Code de zone *', 'onvf-r-code', dd.code_zone) + _fonOnvfChamp('Nom de zone *', 'onvf-r-nom', dd.nom_zone) + _fonOnvfSel('Nature *', 'onvf-r-nature', FON_ONVF_NATURES.map(function (n) { return [n, n]; }), dd.nature_zone || 'urbaine')
      + _fonOnvfChamp('Commune *', 'onvf-r-commune', dd.commune) + _fonOnvfChamp('Localité', 'onvf-r-localite', dd.localite) + _fonOnvfChamp('District', 'onvf-r-district', dd.district) + _fonOnvfChamp('Région', 'onvf-r-region', dd.region)
      + _fonOnvfChamp('Valeur DGI (FCFA/m²) *', 'onvf-r-val', dd.valeur_dgi_m2, 'inputmode="decimal"') + _fonOnvfSel('Unité', 'onvf-r-unite', [['m2', 'm²'], ['ha', 'hectare (non transférable à l\'ERP)']], dd.unite || 'm2')
      + _fonOnvfChamp('Acte / source *', 'onvf-r-source', dd.source) + _fonOnvfChamp('Code source', 'onvf-r-scode', dd.source_code) + _fonOnvfChamp('Version de la source *', 'onvf-r-vsrc', dd.version_source) + _fonOnvfChamp('Date de la source *', 'onvf-r-dsrc', dd.date_source, 'type="date"')
      + _fonOnvfChamp('Début de validité *', 'onvf-r-debut', dd.date_debut, 'type="date"') + _fonOnvfChamp('Fin de validité', 'onvf-r-fin', dd.date_fin, 'type="date"') + _fonOnvfChamp('Justificatif (lien, référence du document)', 'onvf-r-just', dd.justificatif) + '</div>'
      + '<div style="margin:6px 0 12px;"><button class="btn btn-secondary btn-sm" onclick="fonOnvfRefSauver(\'brouillon\')">Enregistrer en brouillon</button> <button class="btn btn-primary btn-sm" onclick="fonOnvfRefSauver(\'a_verifier\')">Soumettre à vérification</button>' + (ed ? ' <button class="btn btn-secondary btn-sm" onclick="_fonOnvfUi.edit=null;fonOnvfEcranRendre()">Annuler la modification</button>' : '') + '</div>'
      + fonOnvfImportUI()
      + '<div style="max-height:260px;overflow:auto;"><table style="width:100%;font-size:12px;"><thead><tr><th style="text-align:left;">Zone</th><th style="text-align:left;">Commune</th><th style="text-align:right;">FCFA/m²</th><th>Source</th><th>Statut</th><th>Saisi par</th><th></th></tr></thead><tbody>'
      + (U.lignes.ref.length ? U.lignes.ref.map(function (l) { var x = l.data, st = x.statut; return '<tr><td>' + E(x.code_zone || '') + ' — ' + E(x.nom_zone || '') + '</td><td>' + E(x.commune || '') + '</td><td style="text-align:right;">' + (x.valeur_dgi_m2 ? F(x.valeur_dgi_m2) : '—') + (x.unite === 'ha' ? ' /ha' : '') + '</td><td>' + E(x.version_source || '') + '</td><td style="text-align:center;">' + _fonOnvfPuce(st) + '</td><td>' + E(x.saisi_par || '') + '</td><td style="white-space:nowrap;">' + fonOnvfBoutons('ref', l) + '</td></tr>'; }).join('') : '<tr><td colspan="7" style="color:var(--blanc-dim);">Aucun barème dans le référentiel.</td></tr>')
      + '</tbody></table></div>';
  } else if (o === 'tdb') {
    corps = U.tdb ? fonOnvfTdbRendre(U.tdb) : (U.tdbMsg ? '<div style="font-size:12px;margin:8px 0;">' + E(U.tdbMsg) + '</div>' : '');
  } else if (o === 'obs') {
    var eo = U.edit && U.edit.cle === 'obs' ? U.edit.ligne : null, od = eo ? eo.data : {};
    corps = '<div style="font-size:11.5px;color:var(--blanc-dim);margin:6px 0;">Observations de marché. <b>Aucune donnée personnelle</b> (ni nom, ni téléphone, ni adresse précise). Le prix au m² est calculé : total ÷ surface. Seules les transactions actées <b>vérifiées</b> servent aux comparables. Justificatif et source obligatoires pour être vérifiée ; le validateur est différent du saisisseur.</div>'
      + '<div class="form-grid">' + _fonOnvfChamp('Code de zone *', 'onvf-o-code', od.code_zone) + _fonOnvfSel('Nature *', 'onvf-o-nature', Object.keys(FON_ONVF_OBS_NATURES).map(function (k) { return [k, FON_ONVF_OBS_NATURES[k]]; }), od.nature_observation || 'transaction_actee')
      + _fonOnvfChamp('Surface (m²) *', 'onvf-o-surf', od.surface_m2, 'inputmode="decimal"') + _fonOnvfChamp('Prix total (FCFA) *', 'onvf-o-total', od.prix_total_fcfa, 'inputmode="decimal"') + _fonOnvfChamp('Date *', 'onvf-o-date', od.date_observation, 'type="date"')
      + _fonOnvfChamp('Source (acte, étude…)', 'onvf-o-source', od.source) + _fonOnvfChamp('Justificatif (référence du document)', 'onvf-o-just', od.justificatif) + '</div>'
      + '<div style="margin:6px 0 12px;"><button class="btn btn-primary btn-sm" onclick="fonOnvfObsSauver()">' + (eo ? 'Enregistrer la modification' : '➕ Ajouter l\'observation') + '</button>' + (eo ? ' <button class="btn btn-secondary btn-sm" onclick="_fonOnvfUi.edit=null;fonOnvfEcranRendre()">Annuler</button>' : '') + '</div>'
      + '<div style="max-height:260px;overflow:auto;"><table style="width:100%;font-size:12px;"><thead><tr><th>Date</th><th style="text-align:left;">Zone</th><th style="text-align:left;">Nature</th><th style="text-align:right;">m²</th><th style="text-align:right;">FCFA/m²</th><th>Statut</th><th>Saisi par</th><th></th></tr></thead><tbody>'
      + (U.lignes.obs.length ? U.lignes.obs.map(function (l) { var x = l.data; return '<tr><td>' + E(x.date_observation || '') + '</td><td>' + E(x.code_zone || '') + '</td><td>' + E(FON_ONVF_OBS_NATURES[x.nature_observation] || '') + '</td><td style="text-align:right;">' + F(x.surface_m2) + '</td><td style="text-align:right;">' + F(x.prix_m2_fcfa) + '</td><td style="text-align:center;">' + _fonOnvfPuce(x.statut_verification) + '</td><td>' + E(x.saisi_par || '') + '</td><td style="white-space:nowrap;">' + fonOnvfBoutons('obs', l) + '</td></tr>'; }).join('') : '<tr><td colspan="8" style="color:var(--blanc-dim);">Aucune observation.</td></tr>')
      + '</tbody></table></div>';
  } else if (o === 'par') {
    corps = '<div style="font-size:11.5px;color:var(--blanc-dim);margin:6px 0;">Seuil de comparables, <b>décidé par le comité technique</b>. Chaque version est définitive (aucune modification) ; une correction est une nouvelle version, avec motif et référence de décision. Création réservée aux validateurs.</div>'
      + '<div class="form-grid">' + _fonOnvfChamp('Observations minimales * (3–50)', 'onvf-p-min', '5', 'inputmode="numeric"') + _fonOnvfChamp('Période en mois * (6–60)', 'onvf-p-mois', '24', 'inputmode="numeric"') + _fonOnvfChamp('Écart max. à la médiane % (5–100, facultatif)', 'onvf-p-ecart', '15', 'inputmode="decimal"')
      + _fonOnvfChamp('Repli de zone (0 aucun, 1 localité, 2 commune, 3 district)', 'onvf-p-repli', '0', 'inputmode="numeric"') + _fonOnvfChamp('Date d\'effet *', 'onvf-p-effet', (typeof today === 'function' ? today() : ''), 'type="date"') + _fonOnvfChamp('Motif *', 'onvf-p-motif', '') + _fonOnvfChamp('Référence de la décision du comité *', 'onvf-p-ref', '') + '</div>'
      + '<div style="margin:6px 0 12px;"><button class="btn btn-primary btn-sm" onclick="fonOnvfParSauver()">Publier une nouvelle version</button></div>'
      + '<table style="width:100%;font-size:12px;"><thead><tr><th>Version</th><th>Effet</th><th>Obs. min.</th><th>Période</th><th>Écart</th><th>Repli</th><th style="text-align:left;">Décision</th><th style="text-align:left;">Motif</th></tr></thead><tbody>'
      + (U.lignes.par.length ? U.lignes.par.slice().sort(function (a, b) { return (b.data.version || 0) - (a.data.version || 0); }).map(function (l, i) { var x = l.data; return '<tr' + (i ? ' style="color:var(--blanc-dim);"' : '') + '><td style="text-align:center;">v' + E(x.version) + (i ? '' : ' <b>(en vigueur)</b>') + '</td><td style="text-align:center;">' + E(x.date_effet) + '</td><td style="text-align:center;">' + E(x.min_observations) + '</td><td style="text-align:center;">' + E(x.periode_mois) + ' m</td><td style="text-align:center;">' + (x.ecart_max_pct ? '±' + E(x.ecart_max_pct) + ' %' : '—') + '</td><td style="text-align:center;">' + E(x.repli_max_niveau == null ? 0 : x.repli_max_niveau) + '</td><td>' + E(x.reference_decision || '') + '</td><td>' + E(x.motif || '') + '</td></tr>'; }).join('') : '<tr><td colspan="8" style="color:var(--blanc-dim);">Aucun paramètre (exécuter observatoire_parametres.sql).</td></tr>')
      + '</tbody></table>';
  } else {
    var r = U.estim;
    corps = '<div style="font-size:11.5px;color:var(--blanc-dim);margin:6px 0;">Estimation d\'une zone : comparables vérifiés si le seuil est atteint, sinon barème administratif en <b>référence seule</b>. Indicatif : à confirmer par expertise.</div>'
      + '<div class="form-grid">' + _fonOnvfChamp('Code de zone *', 'onvf-e-code', '') + _fonOnvfChamp('Surface (m²) *', 'onvf-e-surf', '', 'inputmode="decimal"') + '</div><div style="margin:6px 0 12px;"><button class="btn btn-primary btn-sm" onclick="fonOnvfEstimerUI()">Estimer</button></div>'
      + (r ? '<div style="border:1px solid var(--bordure,#444);border-radius:8px;padding:10px;font-size:12.5px;"><b>' + E(({ estimation_marche_indicative: 'Estimation de marché indicative', reference_administrative_seule: 'Référence administrative seule', donnees_insuffisantes: 'Données insuffisantes' })[r.statut] || r.statut || r.erreur || '') + '</b>'
        + (r.prix_m2_central ? '<br>Fourchette : ' + F(r.prix_m2_bas) + ' – <b>' + F(r.prix_m2_central) + '</b> – ' + F(r.prix_m2_haut) + ' F/m² · total central ' + F(r.valeur_totale_centrale_fcfa) + ' F · échantillon ' + E(r.echantillon) + (r.ecartes ? ' (' + E(r.ecartes) + ' écarté(s))' : '') : '')
        + (r.prix_m2_reference_fcfa ? '<br>Référence DGI : ' + F(r.prix_m2_reference_fcfa) + ' F/m² · total ' + F(r.valeur_totale_reference_fcfa) + ' F' : '')
        + (r.repli && r.repli.niveau > 0 ? '<br>Repli : ' + E(r.repli.libelle) + ' (' + E(r.repli.zones) + ' zones)' : '')
        + (r.parametres ? '<br><span style="color:var(--blanc-dim);">Paramètres v' + E(r.parametres.version) + ' : ' + E(r.parametres.min_observations) + ' obs. min., ' + E(r.parametres.periode_mois) + ' mois</span>' : '')
        + (r.avertissement ? '<br><i>' + E(r.avertissement) + '</i>' : '') + '</div>' : '');
  }
  el.innerHTML = '<div class="modal" style="max-width:1080px;"><div class="modal-header"><h3>🌍 Observatoire des valeurs foncières (ONVF)</h3><button class="btn btn-secondary btn-icon" onclick="closeModal(\'modal-onvf-ecran\')">✕</button></div><div class="modal-body">'
    + '<div style="margin-bottom:8px;">' + onglet('tdb', '📊 Tableau de bord') + onglet('ref', 'Référentiel (barème)') + onglet('obs', 'Observations de marché') + onglet('par', 'Seuil de comparables') + onglet('est', 'Estimer une zone')
    + '<button class="btn btn-secondary btn-sm" onclick="fonOnvfEcranCharger()" title="Relire le serveur">↻ Actualiser</button> <button class="btn btn-secondary btn-sm" onclick="fonOnvfOuvrir()" title="Comparer au barème de l\'ERP">Comparer à l\'ERP</button></div>'
    + (U.msg ? '<div style="font-size:12px;margin:6px 0;">' + E(U.msg) + '</div>' : '') + corps + '</div></div>';
}
function fonOnvfBoutons(cle, l) {
  var st = cle === 'obs' ? l.data.statut_verification : l.data.statut, acts = cle === 'obs' ? fonOnvfActionsObs(st) : fonOnvfActionsRef(st), id = escHtml(l.id), b = '';
  acts.forEach(function (a) { b += '<button class="btn btn-secondary btn-sm" onclick="fonOnvfTransitionUI(\'' + cle + '\',\'' + id + '\',\'' + a.to + '\')">' + a.l + '</button> '; });
  if (fonOnvfModifiable(st)) b += '<button class="btn btn-secondary btn-sm" title="Modifier" onclick="fonOnvfEditer(\'' + cle + '\',\'' + id + '\')">✎</button> ';
  if (fonOnvfSupprimable(st)) b += '<button class="btn btn-secondary btn-sm" title="Supprimer" onclick="fonOnvfSupprimerUI(\'' + cle + '\',\'' + id + '\')">🗑</button>';
  return b;
}
function _fonOnvfLigne(cle, id) { return _fonOnvfUi.lignes[cle].filter(function (l) { return l.id === id; })[0]; }
function fonOnvfEditer(cle, id) { var l = _fonOnvfLigne(cle, id); if (!l) return; _fonOnvfUi.edit = { cle: cle, ligne: l }; fonOnvfEcranRendre(); }
var _fonOnvfG = function (i) { return (document.getElementById(i) || {}).value || ''; };
async function _fonOnvfExec(fn, ok) {
  try { await fn(); _fonOnvfUi.edit = null; if (ok && typeof toast === 'function') toast(ok, 'success'); await fonOnvfEcranCharger(); }
  catch (e) { if (typeof toast === 'function') toast('⛔ ' + e.message, 'error', 9000); }
}
async function fonOnvfRefSauver(statut) {
  if (!exigerDroit('Foncier', _fonOnvfUi.edit ? 'm' : 'c', 'le référentiel foncier')) return;
  var g = _fonOnvfG, r = fonOnvfConstruireRef({ code_zone: g('onvf-r-code'), nom_zone: g('onvf-r-nom'), nature_zone: g('onvf-r-nature'), commune: g('onvf-r-commune'), localite: g('onvf-r-localite'), district: g('onvf-r-district'), region: g('onvf-r-region'),
    valeur_dgi_m2: g('onvf-r-val'), unite: g('onvf-r-unite'), source: g('onvf-r-source'), source_code: g('onvf-r-scode'), version_source: g('onvf-r-vsrc'), date_source: g('onvf-r-dsrc'), date_debut: g('onvf-r-debut'), date_fin: g('onvf-r-fin'), justificatif: g('onvf-r-just') }, statut);
  if (r.erreurs.length) { toast('⛔ ' + r.erreurs.slice(0, 3).join(' · '), 'error', 9000); return; }
  var ed = _fonOnvfUi.edit && _fonOnvfUi.edit.cle === 'ref' ? _fonOnvfUi.edit.ligne : null;
  await _fonOnvfExec(function () { return ed ? fonOnvfMaj('ref', ed, Object.assign({}, r.data)) : fonOnvfCreer('ref', r.data); }, statut === 'a_verifier' ? 'Barème soumis à vérification.' : 'Barème enregistré en brouillon.');
}
async function fonOnvfObsSauver() {
  if (!exigerDroit('Foncier', _fonOnvfUi.edit ? 'm' : 'c', 'une observation de marché')) return;
  var g = _fonOnvfG, r = fonOnvfConstruireObs({ code_zone: g('onvf-o-code'), nature_observation: g('onvf-o-nature'), surface_m2: g('onvf-o-surf'), prix_total_fcfa: g('onvf-o-total'), date_observation: g('onvf-o-date'), source: g('onvf-o-source'), justificatif: g('onvf-o-just') });
  if (r.erreurs.length) { toast('⛔ ' + r.erreurs.slice(0, 3).join(' · '), 'error', 9000); return; }
  var ed = _fonOnvfUi.edit && _fonOnvfUi.edit.cle === 'obs' ? _fonOnvfUi.edit.ligne : null;
  await _fonOnvfExec(function () { return ed ? fonOnvfMaj('obs', ed, r.data) : fonOnvfCreer('obs', r.data); }, 'Observation enregistrée (à vérifier).');
}
async function fonOnvfParSauver() {
  if (!exigerDroit('Foncier', 'c', 'le seuil de comparables')) return;
  var g = _fonOnvfG, r = fonOnvfConstruireParam({ min_observations: g('onvf-p-min'), periode_mois: g('onvf-p-mois'), ecart_max_pct: g('onvf-p-ecart'), repli_max_niveau: g('onvf-p-repli'), date_effet: g('onvf-p-effet'), motif: g('onvf-p-motif'), reference_decision: g('onvf-p-ref') });
  if (r.erreurs.length) { toast('⛔ ' + r.erreurs.slice(0, 3).join(' · '), 'error', 9000); return; }
  await _fonOnvfExec(function () { return fonOnvfCreer('par', r.data); }, 'Nouvelle version du seuil publiée.');
}
async function fonOnvfTransitionUI(cle, id, vers) {
  var l = _fonOnvfLigne(cle, id); if (!l) return;
  var acts = cle === 'obs' ? fonOnvfActionsObs(l.data.statut_verification) : fonOnvfActionsRef(l.data.statut), a = acts.filter(function (x) { return x.to === vers; })[0]; if (!a) return;
  if (!exigerDroit('Foncier', 'm', 'le référentiel foncier')) return;
  var ch = {}; ch[cle === 'obs' ? 'statut_verification' : 'statut'] = vers;
  if (a.motif) { var m = prompt('Motif (obligatoire) :'); if (m === null) return; if (!String(m).trim()) { toast('⛔ Motif obligatoire.', 'error', 6000); return; } ch[a.motif] = String(m).trim(); }
  else if (!confirm(a.l + ' « ' + (l.data.nom_zone || l.data.code_zone || id) + ' » ?')) return;
  await _fonOnvfExec(function () { return fonOnvfMaj(cle, l, ch); }, a.l + ' : fait.');
}
async function fonOnvfSupprimerUI(cle, id) {
  if (!exigerDroit('Foncier', 's', 'le référentiel foncier')) return;
  if (!confirm('Supprimer cette fiche (brouillon ou à vérifier seulement) ?')) return;
  await _fonOnvfExec(function () { return fonOnvfSupprimer(cle, id); }, 'Fiche supprimée.');
}
async function fonOnvfEstimerUI() {
  var code = _fonOnvfG('onvf-e-code').trim(), s = _FON_ONVF_NUM(_fonOnvfG('onvf-e-surf'));
  if (!code || !(s > 0)) { toast('⛔ Code de zone et surface (m²) obligatoires.', 'error', 6000); return; }
  try { _fonOnvfUi.estim = await fonOnvfEstimer(code, s); } catch (e) { toast('⛔ ' + e.message, 'error', 9000); return; }
  fonOnvfEcranRendre();
}
