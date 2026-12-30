const fs = require('fs');

function once(src, before, after, label) {
  const n = src.split(before).length - 1;
  if (n !== 1) throw new Error(label + ': ancre attendue une fois, trouvée ' + n);
  return src.replace(before, after);
}
function patchFunction(src, name, before, after) {
  const start = src.indexOf('function ' + name + '(');
  if (start < 0) throw new Error('Fonction absente : ' + name);
  const end = src.indexOf('\n}', start);
  if (end < 0) throw new Error('Fin de fonction absente : ' + name);
  const body = src.slice(start, end + 2);
  return src.slice(0, start) + once(body, before, after, name) + src.slice(end + 2);
}
const formUi = String.raw`          <div class="form-section-title" style="font-size:13px;color:var(--blanc-dim);">Ventes de logements bâtis</div>
          <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:12px;">
            <div class="form-group"><label>Unités commerciales bâties vendues / an (villa ou immeuble)</label><input type="number" min="0" class="form-control" id="prev-logements-an" oninput="prevRender()" value="0"></div>
            <div class="form-group"><label>Unités bâties disponibles (plafond, 0 = illimité)</label><input type="number" min="0" class="form-control" id="prev-logements-max" oninput="prevRender()" value="0"></div>
          </div>
          <div style="font-size:11px;color:var(--blanc-dim);margin:4px 0 8px;">La clé de répartition répartit les ventes entre les typologies. Une villa compte comme une unité commerciale ; un immeuble R+2 peut représenter une vente et plusieurs logements physiques. Les clés sont automatiquement ramenées à 100 %.</div>
          <div id="prev-logements-types"></div>
          <div style="margin:8px 0 16px;"><button type="button" class="btn btn-secondary btn-sm" onclick="prevAjouterTypologie()">＋ Ajouter une typologie</button></div>
          <div class="form-section-title" style="font-size:13px;color:var(--blanc-dim);">Charges directes (par lot)</div>`;
const helpers = String.raw`function prevAfficherTypologies(types) {
  var box = document.getElementById('prev-logements-types'); if (!box) return;
  types = Array.isArray(types) && types.length ? types : [{ nom: 'Logement standard', cle: 100, prix: 0, cout: 0, logements: 1 }];
  box.innerHTML = '<div class="table-wrap"><table style="width:100%;font-size:12px;"><thead><tr><th>Typologie</th><th>Clé (%)</th><th>Prix de vente / unité (F)</th><th>Coût de revient / unité (F)</th><th>Logements physiques / unité</th><th></th></tr></thead><tbody>'
    + types.map(function(t, i){ return '<tr data-prev-type="' + i + '">'
      + '<td><input class="form-control" data-logement="nom" value="' + escHtml(t.nom || '') + '" oninput="prevRender()" aria-label="Nom de la typologie"></td>'
      + '<td><input type="number" min="0" step="0.1" class="form-control" data-logement="cle" value="' + (Number(t.cle) || 0) + '" oninput="prevRender()"></td>'
      + '<td><input type="number" min="0" class="form-control" data-logement="prix" value="' + (Number(t.prix) || 0) + '" oninput="prevRender()"></td>'
      + '<td><input type="number" min="0" class="form-control" data-logement="cout" value="' + (Number(t.cout) || 0) + '" oninput="prevRender()"></td>'
      + '<td><input type="number" min="1" step="1" class="form-control" data-logement="logements" value="' + Math.max(1, parseInt(t.logements, 10) || 1) + '" oninput="prevRender()"></td>'
      + '<td><button type="button" class="btn btn-secondary btn-sm" onclick="prevSupprimerTypologie(this)" title="Supprimer cette typologie">✕</button></td></tr>'; }).join('')
    + '</tbody></table></div>';
}
function prevLireTypologies() {
  var box = document.getElementById('prev-logements-types'); if (!box) return [];
  return Array.prototype.slice.call(box.querySelectorAll('tr[data-prev-type]')).map(function(tr){
    var val = function(k){ var e = tr.querySelector('[data-logement="' + k + '"]'); return e ? e.value : ''; };
    return { nom: val('nom').trim(), cle: Math.max(0, parseFloat(val('cle')) || 0), prix: Math.max(0, parseFloat(val('prix')) || 0),
      cout: Math.max(0, parseFloat(val('cout')) || 0), logements: Math.max(1, parseInt(val('logements'), 10) || 1) };
  }).filter(function(t){ return !!t.nom; });
}
function prevAjouterTypologie() {
  var types = prevLireTypologies(); types.push({ nom: 'Nouvelle typologie', cle: 0, prix: 0, cout: 0, logements: 1 });
  prevAfficherTypologies(types); prevRender();
}
function prevSupprimerTypologie(btn) {
  var tr = btn && btn.closest('tr[data-prev-type]'); if (!tr) return;
  tr.remove(); if (!prevLireTypologies().length) prevAfficherTypologies([]);
  prevRender();
}

function prevReadForm() {`;
const engine = String.raw`    intM[m] = interet; capM[m] = capital;
  }
  /* Ventes bâties : une unité commerciale peut être une villa ou un immeuble comprenant plusieurs logements. */
  var logementsAn0 = Math.max(0, n0(h.logements_par_an)) * sens.ventes, logementsMax = Math.max(0, n0(h.logements_max));
  var typesLog = Array.isArray(h.logements_types) ? h.logements_types : [], cleTotale = typesLog.reduce(function(a, t){ return a + Math.max(0, n0(t.cle)); }, 0);
  var produitsBatisProgrammes = 0;
  for (var lm = 0; lm < N + lead; lm++) {
    var qAn = logementsAn0 * Math.pow(1 + g, Math.floor(lm / 12)) / 12;
    if (logementsMax > 0) qAn = Math.max(0, Math.min(qAn, logementsMax - produitsBatisProgrammes));
    produitsBatisProgrammes += qAn;
    if (qAn <= 0 || cleTotale <= 0) continue;
    typesLog.forEach(function(tp) {
      var partMix = Math.max(0, n0(tp.cle)) / cleTotale, q = qAn * partMix;
      if (q <= 0) return;
      var caLog = q * Math.max(0, n0(tp.prix)) * sens.prix;
      var coutLog = q * Math.max(0, n0(tp.cout)) * sens.couts;
      var imprevuLog = coutLog * imprevusP;
      for (var wLog = 1; wLog <= dureeTx; wLog++) if (lm - wLog < N) prodCashM[Math.max(0, lm - wLog)] += coutLog * (1 + imprevusP) / dureeTx;
      if (lm >= N) return;
      logementsM[lm] += q; logementsPhysiquesM[lm] += q * Math.max(1, n0(tp.logements));
      saleLogM[lm] += caLog; saleM[lm] += caLog;
      cosM[lm] += coutLog; imprM[lm] += imprevuLog;
      encM[lm] += apport * caLog;
      for (var jLog = 1; jLog <= credit; jLog++) {
        var partLog = (1 - apport) * caLog / credit;
        if (lm + jLog < N) encM[lm + jLog] += partLog;
        else { creancesFin += partLog; creancesFinVA += partLog * vaFin(lm + jLog - N + 1); }
      }
    });
  }
  var debut = new Date(s.date_debut || today());`;

for (const path of ['index.html', 'menko-immo.html']) {
  let s = fs.readFileSync(path, 'utf8');
  s = once(s,
    'masse_salariale_mois: 0, masse_salariale_auto: false, marketing_pct: 2, taxes_locales_an: 0, dotations_an: 0, inflation: 3',
    "masse_salariale_mois: 0, masse_salariale_auto: false, marketing_pct: 2, taxes_locales_an: 0, dotations_an: 0, inflation: 3,\n      logements_par_an: 0, logements_max: 0,\n      logements_types: [{ nom: 'Logement standard', cle: 100, prix: 0, cout: 0, logements: 1 }]",
    path + ' défauts');
  s = once(s, 'o.hyp = Object.assign({}, d.hyp, o.hyp);\n  o.fin = Object.assign({}, d.fin, o.fin);',
    'o.hyp = Object.assign({}, d.hyp, o.hyp);\n  o.hyp.logements_types = (Array.isArray(o.hyp.logements_types) && o.hyp.logements_types.length ? o.hyp.logements_types : d.hyp.logements_types).map(function(t){ return Object.assign({}, t); });\n  o.fin = Object.assign({}, d.fin, o.fin);',
    path + ' normalisation');
  s = once(s, '          <div class="form-section-title" style="font-size:13px;color:var(--blanc-dim);">Charges directes (par lot)</div>', formUi, path + ' formulaire');
  s = once(s, "var PREV_CHAMPS_HYP = { prix_lot: 'prev-prix-lot', lots_par_an: 'prev-lots-an',",
    "var PREV_CHAMPS_HYP = { logements_par_an: 'prev-logements-an', logements_max: 'prev-logements-max', prix_lot: 'prev-prix-lot', lots_par_an: 'prev-lots-an',",
    path + ' champs');
  s = once(s, 'function prevReadForm() {', helpers, path + ' helpers');
  s = once(s, "  s.hyp.masse_salariale_auto = (document.getElementById('prev-masse-auto') || {}).checked || false;\n  s.fin = {};",
    "  s.hyp.masse_salariale_auto = (document.getElementById('prev-masse-auto') || {}).checked || false;\n  s.hyp.logements_types = prevLireTypologies();\n  s.fin = {};",
    path + ' lecture');
  s = patchFunction(s, 'prevFillForm', '  _prevSetMasseAuto(s.hyp.masse_salariale_auto);',
    '  _prevSetMasseAuto(s.hyp.masse_salariale_auto);\n  prevAfficherTypologies(s.hyp.logements_types);');
  s = once(s, 'var lotsM = z(), saleM = z(), cosM = z(), imprM = z(), prodCashM = z(), encM = z(), intM = z(), capM = z();',
    'var lotsM = z(), logementsM = z(), logementsPhysiquesM = z(), saleLogM = z(), saleM = z(), cosM = z(), imprM = z(), prodCashM = z(), encM = z(), intM = z(), capM = z();',
    path + ' tableaux mensuels');
  s = once(s, '    intM[m] = interet; capM[m] = capital;\n  }\n  var debut = new Date(s.date_debut || today());', engine, path + ' moteur');
  s = once(s, 'var a = { y: y, an: debut.getFullYear() + y, lots: 0, CA: 0, prodCost: 0,',
    'var a = { y: y, an: debut.getFullYear() + y, lots: 0, produitsBatis: 0, logementsPhysiques: 0, CA_logements: 0, CA: 0, prodCost: 0,',
    path + ' agrégat annuel');
  s = once(s, '      a.lots += lotsM[mm]; a.CA += saleM[mm]; a.prodCost += cosM[mm];',
    '      a.lots += lotsM[mm]; a.produitsBatis += logementsM[mm]; a.logementsPhysiques += logementsPhysiquesM[mm]; a.CA_logements += saleLogM[mm];\n      a.CA += saleM[mm]; a.prodCost += cosM[mm];',
    path + ' agrégation');
  s = once(s, 'var T = { CA: 0, rNet: 0, ebe: 0, service: 0, isTot: 0, lots: 0 };',
    'var T = { CA: 0, CA_logements: 0, CA_lots: 0, rNet: 0, ebe: 0, service: 0, isTot: 0, lots: 0, produitsBatis: 0, logementsPhysiques: 0 };',
    path + ' totaux init');
  s = once(s, 'years.forEach(function(a){ T.CA += a.CA; T.rNet += a.rNet; T.ebe += a.ebe; T.service += a.interets + a.rembCapital; T.isTot += a.is; T.lots += a.lots; });',
    'years.forEach(function(a){ T.CA += a.CA; T.CA_logements += a.CA_logements; T.rNet += a.rNet; T.ebe += a.ebe; T.service += a.interets + a.rembCapital; T.isTot += a.is; T.lots += a.lots; T.produitsBatis += a.produitsBatis; T.logementsPhysiques += a.logementsPhysiques; });\n  T.CA_lots = T.CA - T.CA_logements;',
    path + ' totaux');
  s = once(s, 'stockFin: stock, detteFiscaleFin: dette, lotsVendus: lotsHorizon, plafondAtteint: lotsMax > 0 && lotsHorizon >= lotsMax - 1e-6,',
    'stockFin: stock, detteFiscaleFin: dette, lotsVendus: lotsHorizon, plafondAtteint: lotsMax > 0 && lotsHorizon >= lotsMax - 1e-6,\n    produitsBatisVendus: _cexpSomme12(logementsM), logementsPhysiquesVendus: _cexpSomme12(logementsPhysiquesM), CA_logements: T.CA_logements,\n    plafondLogementsAtteint: logementsMax > 0 && _cexpSomme12(logementsM) >= logementsMax - 1e-6,',
    path + ' retour moteur');
  const slash = String.fromCharCode(92);
  const alertPattern = /^(\s*if \(c\.plafondAtteint\) alertes\.push\(.*\);)$/m;
  const alertMatch = s.match(alertPattern);
  if (!alertMatch) throw new Error(path + ' : ligne alerte lots introuvable');
  const alertLogements = "  if (c.plafondLogementsAtteint) alertes.push('Plafond de ' + s.hyp.logements_max + ' unités bâties atteint : les ventes de logements sont arrêtées avant la fin de la période.');";
  s = s.replace(alertPattern, alertMatch[1] + "\n" + alertLogements);
  s = once(s, "    + kpi('CA cumulé (' + c.H + ' ans)', fmtF((c.totals.CA)) + ' F', 'var(--vert)', c.totals.lots.toFixed(0) + ' lots')",
    "    + kpi('CA cumulé (' + c.H + ' ans)', fmtF((c.totals.CA)) + ' F', 'var(--vert)', c.totals.lots.toFixed(0) + ' lots')\n    + kpi('CA logements bâtis', fmtF(c.CA_logements) + ' F', 'var(--bleu)', c.produitsBatisVendus.toFixed(0) + ' unités commerciales · ' + c.logementsPhysiquesVendus.toFixed(0) + ' logements physiques')",
    path + ' KPI');
  fs.writeFileSync(path, s, 'utf8');
}
const testPath = 'tests-caisse/previsionnel-bp.test.js';
let tests = fs.readFileSync(testPath, 'utf8');
tests = tests.replace("assert.equal(r.relu, '15000000');", "assert.equal(r.relu, '15 000 000');");
tests = tests.replace("assert.deepEqual(r.seed, ['15000000', '3', '600000']);", "assert.deepEqual(r.seed, ['15 000 000', '3', '600000']);");
if (!tests.includes("moteur : ventes bâties, mix typologique")) {
  tests += String.raw`

test('moteur : ventes bâties, mix typologique, coûts, encaissements et plafond', async () => {
  const app = await ouvrirApp();
  try {
    const r = await app.page.evaluate(() => {
      const s = _prevDefaut(), base = _prevCompute(_prevDefaut());
      s.hyp.logements_par_an = 12;
      s.hyp.logements_max = 24;
      s.hyp.logements_types = [
        { nom: 'Villa', cle: 50, prix: 100, cout: 40, logements: 1 },
        { nom: 'Immeuble R+2', cle: 50, prix: 300, cout: 180, logements: 3 }
      ];
      const c = _prevCompute(s);
      const round = _prevNormaliser(s);
      APP._prevCurrent = _prevDefaut(); prevFillForm(s);
      const lu = prevReadForm();
      return {
        produits: c.produitsBatisVendus, physiques: c.logementsPhysiquesVendus,
        ca: c.CA_logements, caTotalDelta: c.totals.CA - base.totals.CA,
        coutDelta: c.years.reduce((a, y) => a + y.prodCost, 0) - base.years.reduce((a, y) => a + y.prodCost, 0),
        caAnnuel: c.years.reduce((a, y) => a + y.CA_logements, 0),
        plafond: c.plafondLogementsAtteint,
        typesPersistes: round.hyp.logements_types.length,
        formulaire: [lu.hyp.logements_par_an, lu.hyp.logements_types.length, lu.hyp.logements_types[1].logements]
      };
    });
    assert.equal(r.produits, 24);
    assert.equal(r.physiques, 48);
    assert.ok(Math.abs(r.ca - 4800) < 1e-6);
    assert.ok(Math.abs(r.caTotalDelta - 4800) < 1e-6);
    assert.ok(Math.abs(r.coutDelta - 2640) < 1e-6);
    assert.ok(Math.abs(r.caAnnuel - 4800) < 1e-6);
    assert.equal(r.plafond, true);
    assert.equal(r.typesPersistes, 2);
    assert.deepEqual(r.formulaire, [12, 2, 3]);
    assert.deepEqual(app.etat.erreursPage, []);
  } finally { await app.fermer(); }
});
`;
  fs.writeFileSync(testPath, tests, 'utf8');
}
console.log('Correctif appliqué aux deux pages et test de non-régression ajouté.');
