/* Foncier — pont ONVF → ERP : le référentiel national PROPOSE, l'ERP DÉCIDE.
   Lit la fonction serveur onvf_bareme_pour_erp (barème administratif publié, lecture seule), compare au barème de l'ERP
   et laisse le personnel créer lui-même les versions (fonVvEnregistrer : motif tracé, ancienne version conservée, sync normale).
   Jamais d'écrasement, jamais d'application automatique ; les valeurs de marché ne transitent pas par ce pont.
   Serveur : supabase/observatoire_pont_erp.sql. Chargé après foncier-valeurs-venales.js ; dépendances résolues à l'appel. */

/* Classe chaque ligne du référentiel par rapport aux versions EN VIGUEUR de l'ERP (clé commune + zone + année).
   nouveau = absent de l'ERP ; identique = même valeur ; difference = valeur différente (nouvelle version, motif obligatoire) ;
   difference_locale = valeur différente d'une saisie manuelle (non issue du référentiel) : décision explicite requise. */
/* ── Rapprochement flou des noms de zone : SUGGESTION seulement, jamais appliqué seul ──
   Normalisation : accents, casse, ponctuation, chiffres romains → arabes, mots vides et abréviations courantes.
   Garde-fous : même commune (exacte après normalisation), mêmes chiffres (« Riviera 2 » ≠ « Riviera 3 »), score ≥ seuil sur les mots triés.
   Un nom plus long ou plus court (« Riviera » / « Riviera Golf ») n'est JAMAIS rapproché : ce sont des zones distinctes. */
var FON_ONVF_SEUIL_ZONE = 0.85;
function fonOnvfNormZone(s) {
  var rom = { i: '1', ii: '2', iii: '3', iv: '4', v: '5', vi: '6', vii: '7', viii: '8', ix: '9', x: '10' }, vide = { de: 1, du: 1, des: 1, la: 1, le: 1, les: 1, d: 1, l: 1, et: 1, a: 1, au: 1, aux: 1 },
      abr = { quartier: 'qt', qtier: 'qt', quart: 'qt', avenue: 'av', boulevard: 'bd', residence: 'res', village: 'vil', extension: 'ext', zone: 'zn' };
  var t = String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(Boolean);
  return t.filter(function (w) { return !vide[w]; }).map(function (w) { return rom[w] || abr[w] || w; }).sort();
}
function fonOnvfDist(a, b) {
  var m = a.length, n = b.length, d = [], i, j;
  for (i = 0; i <= m; i++) { d[i] = [i]; }
  for (j = 1; j <= n; j++) { d[0][j] = j; }
  for (i = 1; i <= m; i++) for (j = 1; j <= n; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a.charAt(i - 1) === b.charAt(j - 1) ? 0 : 1));
  return d[m][n];
}
/* Score 0..1 ; 0 si les chiffres diffèrent ou si un nom est vide. */
function fonOnvfScoreZone(a, b) {
  var ta = fonOnvfNormZone(a), tb = fonOnvfNormZone(b);
  if (!ta.length || !tb.length) return 0;
  var na = ta.filter(function (w) { return /^\d+$/.test(w); }).join(','), nb = tb.filter(function (w) { return /^\d+$/.test(w); }).join(',');
  if (na !== nb) return 0;
  var sa = ta.join(' '), sb = tb.join(' '), mx = Math.max(sa.length, sb.length);
  return mx ? Math.round((1 - fonOnvfDist(sa, sb) / mx) * 100) / 100 : 0;
}
/* Zones de l'ERP (même commune, même année, nom différent) qui ressemblent à la zone du référentiel. */
function fonOnvfProches(l, actives) {
  var cn = fonVvNorm(l.commune), zn = fonVvNorm(l.zone), an = parseInt(l.annee, 10), vus = {};
  return (actives || []).map(function (r) { return { ex: r, score: fonVvNorm(r.commune) === cn && parseInt(r.annee, 10) === an && fonVvNorm(r.zone) !== zn ? fonOnvfScoreZone(l.zone, r.zone) : 0 }; })
    .filter(function (x) { if (x.score < FON_ONVF_SEUIL_ZONE || vus[fonVvNorm(x.ex.zone)]) return false; vus[fonVvNorm(x.ex.zone)] = 1; return true; })
    .sort(function (a, b) { return b.score - a.score; }).slice(0, 3);
}

function fonOnvfClasser(lignes, actives) {
  var out = [];
  (lignes || []).forEach(function (l) {
    var an = parseInt(l.annee, 10), m2 = parseFloat(l.valeur_m2);
    if (!l.commune || !l.zone || !(an >= 1900 && an <= 2099) || !(m2 > 0)) { out.push({ l: l, etat: 'invalide' }); return; }
    var ex = (actives || []).filter(function (r) { return fonVvMemeCle(r, l.commune, l.zone, an); })[0];
    if (!ex) { out.push({ l: l, etat: 'nouveau', proches: fonOnvfProches(l, actives) }); return; }
    if (parseFloat(ex.valeur_m2) === m2) { out.push({ l: l, etat: 'identique', ex: ex }); return; }
    out.push({ l: l, etat: /^ONVF:/.test(String(ex.reference || '')) ? 'difference' : 'difference_locale', ex: ex });
  });
  return out;
}
/* Applique les lignes choisies. Aucune ligne n'est écrite si le motif manque pour une différence. */
async function fonOnvfAppliquer(classees, ids, motif) {
  var sel = (classees || []).filter(function (c) { return ids.indexOf(c.l.onvf_id + '|' + c.l.annee) >= 0 && c.etat !== 'identique' && c.etat !== 'invalide'; });
  /* Rattachement explicite (choix du personnel) : la zone de l'ERP garde son orthographe, la ligne devient une nouvelle version de cette zone. */
  sel = sel.map(function (c) { var p = c.rattache != null && c.proches ? c.proches[c.rattache] : null; return p ? { l: c.l, etat: 'difference_locale', ex: p.ex, rattache_a: p.ex.zone } : c; });
  if (!sel.length) return { erreur: 'Aucune ligne à appliquer.' };
  motif = String(motif || '').trim();
  if (sel.some(function (c) { return c.ex; }) && !motif) return { erreur: 'Motif obligatoire pour une nouvelle version d\'un barème existant.' };
  var ajoutes = 0, versions = 0;
  for (var i = 0; i < sel.length; i++) {
    var c = sel[i], l = c.l;
    var r = await fonVvEnregistrer({ commune: c.ex && c.rattache_a ? c.ex.commune : l.commune, zone: c.rattache_a || l.zone, annee: l.annee, valeur_m2: l.valeur_m2, source: l.source, reference: l.reference, date_effet: l.date_effet,
      motif: c.ex ? motif + ' (' + l.reference + (c.rattache_a ? ', rattachée depuis « ' + l.zone + ' »' : '') + ')' : '' });
    if (r.erreur && /Identique/.test(r.erreur)) continue;
    if (r.erreur) return { erreur: r.erreur, ajoutes: ajoutes, versions: versions };
    if (c.ex) versions++; else ajoutes++;
  }
  return { ok: true, ajoutes: ajoutes, versions: versions };
}
async function fonOnvfCharger(annee) {
  if (typeof SB === 'undefined' || !SB || !SB.url) throw new Error('Serveur non configuré.');
  var ctrl = (typeof AbortController !== 'undefined') ? new AbortController() : null, tm = ctrl ? setTimeout(function () { ctrl.abort(); }, 25000) : null, r;
  try { r = await fetch(SB.url.replace(/\/+$/, '') + '/rest/v1/rpc/onvf_bareme_pour_erp', { method: 'POST', headers: { 'apikey': SB.key, 'Authorization': 'Bearer ' + sbAuth(), 'Content-Type': 'application/json' }, body: JSON.stringify({ p_annee: annee || null }), signal: ctrl ? ctrl.signal : undefined }); }
  catch (e) { throw new Error(e && e.name === 'AbortError' ? 'Délai dépassé (25 s) : réessayez.' : 'Serveur injoignable (hors ligne ?).'); } finally { if (tm) clearTimeout(tm); }
  if (r.status === 404) throw new Error('Fonction serveur absente : exécuter supabase/observatoire_pont_erp.sql.');
  if (r.status === 401 || r.status === 403) throw new Error('Session du personnel requise : reconnectez-vous.');
  if (!r.ok) throw new Error('Référentiel indisponible (' + r.status + ').');
  var v = await r.json();
  if (v && v.erreur) throw new Error(v.erreur === 'acces_personnel_requis' ? 'Droit de lecture foncier requis.' : String(v.erreur));
  if (!v || !Array.isArray(v.lignes)) throw new Error('Réponse du serveur invalide.');
  return v;
}

/* ── Interface ── */
var _fonOnvf = { classees: [], exclus: [], annee: null };
function fonOnvfOuvrir() {
  var el = document.getElementById('modal-onvf');
  if (!el) { el = document.createElement('div'); el.className = 'modal-overlay'; el.id = 'modal-onvf'; document.body.appendChild(el); }
  el.classList.add('open'); _fonOnvf = { classees: [], exclus: [], annee: _fonOnvf.annee }; fonOnvfRendre('');
}
async function fonOnvfActualiser() {
  var a = parseInt((document.getElementById('onvf-annee') || {}).value, 10) || null; _fonOnvf.annee = a;
  fonOnvfRendre('⏳ Lecture du référentiel…');
  try { var v = await fonOnvfCharger(a); _fonOnvf.classees = fonOnvfClasser(v.lignes, fonVvActives()); _fonOnvf.exclus = v.exclus || []; fonOnvfRendre(''); }
  catch (e) { fonOnvfRendre('⛔ ' + e.message); }
}
function fonOnvfRendre(msg) {
  var el = document.getElementById('modal-onvf'); if (!el) return;
  var E = escHtml, C = _fonOnvf.classees, lib = { nouveau: 'Nouveau', identique: 'Identique', difference: 'Valeur différente (ONVF précédent)', difference_locale: 'Valeur différente de votre saisie', invalide: 'Invalide' };
  var lignes = C.map(function (c, i) { var l = c.l, act = c.etat !== 'identique' && c.etat !== 'invalide', id = l.onvf_id + '|' + l.annee;
    return '<tr><td>' + (act ? '<input type="checkbox" class="onvf-sel" value="' + E(id) + '"' + (c.etat === 'nouveau' && !(c.proches && c.proches.length) ? ' checked' : '') + '>' : '') + '</td><td>' + E(l.commune) + '</td><td>' + E(l.zone) + '</td><td style="text-align:center;">' + E(l.annee) + '</td>'
      + '<td style="text-align:right;">' + fmtF(l.valeur_m2) + '</td><td style="text-align:right;">' + (c.ex ? fmtF(c.ex.valeur_m2) : '—') + '</td><td>' + lib[c.etat] + fonOnvfProchesUI(c, i) + '</td><td style="font-size:11px;color:var(--blanc-dim);">' + E(l.reference) + '</td></tr>'; }).join('');
  el.innerHTML = '<div class="modal" style="max-width:980px;"><div class="modal-header"><h3>🌍 Barème du référentiel national</h3><button class="btn btn-secondary btn-icon" onclick="closeModal(\'modal-onvf\')">✕</button></div><div class="modal-body">'
    + '<div style="font-size:11.5px;color:var(--blanc-dim);margin-bottom:8px;">Le référentiel <b>propose</b>, vous <b>décidez</b> : rien n\'est appliqué sans votre sélection. Chaque ligne appliquée crée une version tracée (référence ONVF) ; l\'ancienne reste consultable. Barème administratif publié uniquement, jamais de valeur de marché.</div>'
    + '<div style="display:flex;gap:8px;align-items:center;margin-bottom:8px;"><label style="font-size:12px;">Année</label><input class="form-control" id="onvf-annee" type="number" style="width:90px;" value="' + E(_fonOnvf.annee || new Date().getFullYear()) + '"><button class="btn btn-secondary btn-sm" onclick="fonOnvfActualiser()">Lire le référentiel</button></div>'
    + (msg ? '<div style="font-size:12px;margin:6px 0;">' + E(msg) + '</div>' : '')
    + (C.length ? '<div style="max-height:300px;overflow:auto;"><table style="width:100%;font-size:12px;"><thead><tr><th></th><th style="text-align:left;">Commune</th><th style="text-align:left;">Zone</th><th>Année</th><th style="text-align:right;">Référentiel</th><th style="text-align:right;">ERP</th><th style="text-align:left;">État</th><th style="text-align:left;">Référence</th></tr></thead><tbody>' + lignes + '</tbody></table></div>'
      + '<div style="margin-top:8px;"><label style="font-size:11px;">Motif (obligatoire pour une valeur différente)</label><input class="form-control" id="onvf-motif" value="Alignement sur le référentiel national"></div>'
      + '<div style="margin-top:8px;"><button class="btn btn-primary btn-sm" onclick="fonOnvfAppliquerUI()">Appliquer la sélection</button></div>' : '')
    + (_fonOnvf.exclus.length ? '<div style="font-size:11px;color:var(--blanc-dim);margin-top:8px;">' + _fonOnvf.exclus.length + ' entrée(s) non transférables (unité autre que m², commune absente…) : à traiter dans le référentiel.</div>' : '')
    + '</div></div>';
}
/* Suggestion de rapprochement : choix explicite par ligne, rien n'est présélectionné. */
function fonOnvfProchesUI(c, i) {
  if (!c.proches || !c.proches.length) return '';
  var E = escHtml;
  return '<div style="font-size:11px;color:#c60;margin-top:3px;">⚠ Ressemble à une zone existante :</div><select class="form-control" style="font-size:11px;padding:2px;" onchange="fonOnvfRattacher(' + i + ',this.value)">'
    + '<option value="">Créer comme nouvelle zone</option>'
    + c.proches.map(function (p, k) { return '<option value="' + k + '"' + (c.rattache === k ? ' selected' : '') + '>Rattacher à « ' + E(p.ex.zone) + ' » (' + Math.round(p.score * 100) + ' %)</option>'; }).join('') + '</select>';
}
function fonOnvfRattacher(i, v) { var c = _fonOnvf.classees[i]; if (c) c.rattache = v === '' ? null : parseInt(v, 10); }
async function fonOnvfAppliquerUI() {
  if (!exigerDroit('Foncier', 'c', 'des valeurs vénales')) return;
  var ids = Array.prototype.map.call(document.querySelectorAll('#modal-onvf .onvf-sel:checked'), function (x) { return x.value; });
  var r = await fonOnvfAppliquer(_fonOnvf.classees, ids, (document.getElementById('onvf-motif') || {}).value);
  if (r.erreur) { toast('⛔ ' + r.erreur, 'error', 8000); return; }
  toast(r.ajoutes + ' ajoutée(s), ' + r.versions + ' nouvelle(s) version(s).', 'success');
  _fonOnvf.classees = fonOnvfClasser(_fonOnvf.classees.map(function (c) { return c.l; }), fonVvActives()); fonOnvfRendre('');
  if (typeof fonVvRendre === 'function' && document.getElementById('modal-vv')) fonVvRendre();
}
