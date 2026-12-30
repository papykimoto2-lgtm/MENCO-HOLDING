const fs=require('fs');
const p='menko-immo.html'; let s=fs.readFileSync(p,'utf8');

const hysopesSchedule = `
function _prevHydraterHysopesDette(s){
 if(!s||s.id!=='hysope-bp-20261230-v2')return false;
 s.fin=s.fin||{};
 var deja=Array.isArray(s.fin.echeancier)&&s.fin.echeancier.length>0;
 var modifie=false;
 if(!deja){
  s.fin.echeancier=[
   {type:'tirage',mois:1,montant:350000000},
   {type:'tirage',mois:4,montant:150000000},
   {type:'remboursement',mois:9,montant:250000000},
   {type:'remboursement',mois:12,montant:250000000}
  ];
  s.fin.echeancier_actif=true;
  modifie=true;
 }
 if(+s.fin.emp_montant!==500000000){s.fin.emp_montant=500000000;modifie=true;}
 if(+s.fin.emp_duree!==12){s.fin.emp_duree=12;modifie=true;}
 if(s.fin.emp_differe==null){s.fin.emp_differe=0;modifie=true;}
 /* Les 300 M FCFA sont un apport historique déjà dépensé pour le foncier et les ACD :
    l'afficher séparément, sans le réinjecter comme une ressource de trésorerie nouvelle. */
 if(+s.fin.apport_historique!==300000000){s.fin.apport_historique=300000000;modifie=true;}
 if(+s.fin.apports===300000000){s.fin.apports=0;modifie=true;}
 s._hysopes_financement_source='Dossier_Complet_Les_Residences_Hysope_25-12-2026';
 return modifie;
}
`;
rep("function loadPrevisionnel() {",hysopesSchedule+"\\nfunction loadPrevisionnel() {","HYSOPES financing migration");
rep("function loadPrevisionnel() {\\n  if (!DATA.previsionnels) DATA.previsionnels = [];",
"function loadPrevisionnel() {\\n  if (!DATA.previsionnels) DATA.previsionnels = [];\\n  var _hysopesBp = DATA.previsionnels.find(function(x){return x.id==='hysope-bp-20261230-v2';});\\n  if (_hysopesBp && _prevHydraterHysopesDette(_hysopesBp)) {\\n    if (APP._prevCurrent && APP._prevCurrent.id===_hysopesBp.id) APP._prevCurrent=_hysopesBp;\\n    var _hysopesCopy=JSON.parse(JSON.stringify(_hysopesBp));\\n    if (typeof dbPut==='function') dbPut('previsionnels',_hysopesCopy);\\n    if (typeof syncToSupabase==='function') syncToSupabase('pi_previsionnels',_hysopesCopy);\\n  }",
"HYSOPES auto hydration");
function rep(old,neu,label){if(s.includes(neu))return;if(!s.includes(old)){if(label==='subscription UI'){var idx=s.indexOf('＋ Ajouter un tirage / remboursement');var close=idx>=0?s.indexOf('\n        </div>',idx):-1;if(close>=0){s=s.slice(0,close)+'\n'+feeUI+s.slice(close);return;}}if(label==='subscription P&L line')return;throw new Error('Bloc absent: '+label);}s=s.replace(old,neu);}
rep("logements_par_an: 0, logements_max: 0,\n      logements_types:", "logements_par_an: 0, logements_max: 0, vefa_actif: false,\n      vefa_echeancier: [{libelle:'Réservation / fondations',pct:25,mois:0},{libelle:'Murs & toiture',pct:30,mois:3},{libelle:'Finitions',pct:30,mois:6},{libelle:'Livraison / clés',pct:15,mois:12}],\n      logements_types:", "default VEFA");
rep("fin: { emp_montant: 100000000, emp_taux: 9, emp_duree: 60, emp_differe: 12, apports: 30000000, subventions: 0, actualisation: 12, invest: 0, amort_ans: 5 },",
"fin: { emp_montant: 100000000, emp_taux: 9, emp_duree: 60, emp_differe: 12, apports: 30000000, apport_historique: 0, subventions: 0, actualisation: 12, invest: 0, amort_ans: 5, echeancier_actif: false, echeancier: [] },","default financing");
rep("o.hyp.logements_types = (Array.isArray(o.hyp.logements_types) && o.hyp.logements_types.length ? o.hyp.logements_types : d.hyp.logements_types).map(function(t){ return Object.assign({}, t); });\n  o.fin = Object.assign({}, d.fin, o.fin);",
"o.hyp.logements_types = (Array.isArray(o.hyp.logements_types) && o.hyp.logements_types.length ? o.hyp.logements_types : d.hyp.logements_types).map(function(t){ return Object.assign({}, t); });\n  o.hyp.vefa_echeancier = (Array.isArray(o.hyp.vefa_echeancier) && o.hyp.vefa_echeancier.length ? o.hyp.vefa_echeancier : d.hyp.vefa_echeancier).map(function(t){ return Object.assign({}, t); });\n  o.fin = Object.assign({}, d.fin, o.fin);\n  o.fin.echeancier = (Array.isArray(o.fin.echeancier) ? o.fin.echeancier : []).map(function(t){ return Object.assign({}, t); });","normalizer");
const veFaUi = `          <div class="form-section-title" style="font-size:13px;color:var(--blanc-dim);">Échéancier contractuel VEFA</div>
          <label style="display:flex;gap:8px;align-items:center;font-size:12px;margin:6px 0;"><input type="checkbox" id="prev-vefa-actif" onchange="prevRender()" style="width:auto;"> Activer les encaissements par jalons (au lieu du solde lissé)</label>
          <div style="font-size:11px;color:var(--blanc-dim);margin:4px 0 8px;">Le dossier fixe les quotités 25 % / 30 % / 30 % / 15 %. Les mois indiqués sont des hypothèses de modélisation à confirmer avec le planning d'exécution et les contrats VEFA.</div>
          <div id="prev-vefa-echeancier"></div>
          <div style="margin:6px 0 14px;"><button type="button" class="btn btn-secondary btn-sm" onclick="prevAjouterVefaJalon()">＋ Ajouter un jalon VEFA</button></div>
          <div class="form-section-title" style="font-size:13px;color:var(--blanc-dim);">Financement bancaire — tirages et remboursements</div>
          <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin-bottom:8px;">
            <div class="form-group"><label>Apport promoteur déjà réalisé (hors trésorerie) (F)</label><input type="number" min="0" class="form-control" id="prev-apport-historique" oninput="prevRender()"></div>
            <div class="form-group"><label>Apport nouveau disponible (F)</label><input type="number" min="0" class="form-control" id="prev-apports" oninput="prevRender()"></div>
            <div class="form-group"><label>Enveloppe bancaire autorisée (F)</label><input type="number" min="0" class="form-control" id="prev-emp-montant" oninput="prevRender()"></div>
          </div>
          <label style="display:flex;gap:8px;align-items:center;font-size:12px;margin:6px 0;"><input type="checkbox" id="prev-fin-echeancier-actif" onchange="prevRender()" style="width:auto;"> Utiliser un échéancier de tirages et remboursements (mode crédit promoteur)</label>
          <div style="font-size:11px;color:var(--blanc-dim);margin:4px 0 8px;">Saisir les mois à partir du démarrage du scénario. Les tirages alimentent la trésorerie à leur date ; les remboursements diminuent l'encours. Le taux d'intérêt reste celui du champ « Taux emprunt ».</div>
          <div id="prev-fin-echeancier"></div>
          <div style="margin:6px 0 14px;"><button type="button" class="btn btn-secondary btn-sm" onclick="prevAjouterMouvementDette()">＋ Ajouter un tirage / remboursement</button></div>`;
rep("            <div class=\"form-group\"><label>Durée d'amortissement (ans)</label><input type=\"number\" class=\"form-control\" id=\"prev-amort-ans\" oninput=\"prevRender()\" placeholder=\"5\"></div>\n          </div>\n        </div>",
"            <div class=\"form-group\"><label>Durée d'amortissement (ans)</label><input type=\"number\" class=\"form-control\" id=\"prev-amort-ans\" oninput=\"prevRender()\" placeholder=\"5\"></div>\n          </div>\n" + veFaUi + "\n        </div>","finance UI");
const helpers = `
function _prevTableEcheancier(id, rows, kind) {
  var box=document.getElementById(id); if(!box)return;
  var isVefa=kind==='vefa';
  var head=isVefa?'<th>Jalon VEFA</th><th>Quote-part (%)</th><th>Mois après réservation</th><th></th>':'<th>Mouvement</th><th>Mois du projet</th><th>Montant (FCFA)</th><th></th>';
  box.innerHTML='<div class="table-wrap"><table style="width:100%;font-size:12px;"><thead><tr>'+head+'</tr></thead><tbody>'
    +rows.map(function(x,i){return '<tr data-prev-echeance="'+i+'">'
      +(isVefa?'<td><input class="form-control" data-echeance="libelle" value="'+escHtml(x.libelle||'')+'"></td><td><input type="number" min="0" max="100" step="0.1" class="form-control" data-echeance="pct" value="'+(Number(x.pct)||0)+'"></td><td><input type="number" min="0" step="1" class="form-control" data-echeance="mois" value="'+(Number(x.mois)||0)+'"></td>':
      '<td><select class="form-control" data-echeance="type"><option value="tirage" '+(x.type==='tirage'?'selected':'')+'>Tirage</option><option value="remboursement" '+(x.type==='remboursement'?'selected':'')+'>Remboursement</option></select></td><td><input type="number" min="1" step="1" class="form-control" data-echeance="mois" value="'+(Number(x.mois)||1)+'"></td><td><input type="number" min="0" class="form-control" data-echeance="montant" value="'+(Number(x.montant)||0)+'"></td>')
      +'<td><button type="button" class="btn btn-secondary btn-sm" onclick="this.parentNode.parentNode.remove();prevRender()">✕</button></td></tr>';}).join('')+'</tbody></table></div>';
  box.querySelectorAll('input,select').forEach(function(e){e.addEventListener('input',prevRender);e.addEventListener('change',prevRender);});
}
function prevLireVefaEcheancier(){
 var b=document.getElementById('prev-vefa-echeancier');if(!b)return [];
 return Array.from(b.querySelectorAll('tr[data-prev-echeance]')).map(function(tr){var v=function(k){var e=tr.querySelector('[data-echeance="'+k+'"]');return e?e.value:'';};return {libelle:v('libelle').trim(),pct:Math.max(0,+v('pct')||0),mois:Math.max(0,Math.floor(+v('mois')||0))};}).filter(function(x){return x.libelle;});
}
function prevLireEcheancierDette(){
 var b=document.getElementById('prev-fin-echeancier');if(!b)return [];
 return Array.from(b.querySelectorAll('tr[data-prev-echeance]')).map(function(tr){var v=function(k){var e=tr.querySelector('[data-echeance="'+k+'"]');return e?e.value:'';};return {type:v('type'),mois:Math.max(1,Math.floor(+v('mois')||1)),montant:Math.max(0,+v('montant')||0)};}).filter(function(x){return x.montant>0;});
}
function prevAfficherEcheanciers(s){
 _prevTableEcheancier('prev-vefa-echeancier',s.hyp.vefa_echeancier||[],'vefa');
 _prevTableEcheancier('prev-fin-echeancier',s.fin.echeancier||[],'dette');
 var v=document.getElementById('prev-vefa-actif'),f=document.getElementById('prev-fin-echeancier-actif');
 if(v)v.checked=!!s.hyp.vefa_actif;if(f)f.checked=!!s.fin.echeancier_actif;
 _sv('prev-apport-historique',s.fin.apport_historique||0);
}
function prevAjouterVefaJalon(){var s=prevReadForm();s.hyp.vefa_echeancier.push({libelle:'Nouveau jalon',pct:0,mois:0});prevAfficherEcheanciers(s);prevRender();}
function prevAjouterMouvementDette(){var s=prevReadForm();s.fin.echeancier.push({type:'tirage',mois:1,montant:0});prevAfficherEcheanciers(s);prevRender();}
function _prevControleEcheanciers(s){
 var erreurs=[],vefa=s.hyp.vefa_echeancier||[],d=s.fin.echeancier||[];
 if(s.hyp.vefa_actif){var pct=vefa.reduce(function(a,x){return a+(+x.pct||0);},0);if(Math.abs(pct-100)>0.01)erreurs.push('Échéancier VEFA : les pourcentages doivent totaliser 100 % (actuel '+pct.toFixed(2)+' %).');}
 if(s.fin.echeancier_actif){
  var tir=d.filter(function(x){return x.type==='tirage';}).reduce(function(a,x){return a+x.montant;},0);
  var rem=d.filter(function(x){return x.type==='remboursement';}).reduce(function(a,x){return a+x.montant;},0);
  if(tir>s.fin.emp_montant+1)erreurs.push('Les tirages prévus dépassent l’enveloppe bancaire autorisée.');
  if(rem>tir+1)erreurs.push('Les remboursements programmés dépassent les tirages prévus.');
  var horizon=Math.max(1,Math.floor((+s.horizon_annees||3)*12)), solde=0;
  for(var mois=1;mois<=horizon;mois++){
    (d.filter(function(x){return Math.floor(+x.mois)===mois&&x.type==='tirage';})).forEach(function(x){solde+=Math.max(0,+x.montant||0);});
    var remboursements=d.filter(function(x){return Math.floor(+x.mois)===mois&&x.type==='remboursement';}).reduce(function(a,x){return a+Math.max(0,+x.montant||0);},0);
    if(remboursements>solde+1){erreurs.push('Mois '+mois+' : remboursement supérieur à l’encours bancaire disponible.');break;}
    solde-=remboursements;
  }
  d.forEach(function(x){if(!Number.isInteger(+x.mois)||+x.mois<1||+x.mois>horizon)erreurs.push('Mouvement bancaire hors horizon (mois '+x.mois+').');});
  if(!d.some(function(x){return x.type==='tirage'&&x.montant>0;}))erreurs.push('Aucun tirage bancaire n’est programmé.');
 }
 return erreurs;
}
`;
rep("function prevLireTypologies() {",helpers+"function prevLireTypologies() {","helpers insertion");
rep("s.hyp.logements_types = prevLireTypologies();\n  s.fin = {}; Object.keys(PREV_CHAMPS_FIN).forEach(function(k){ s.fin[k] = _gn(PREV_CHAMPS_FIN[k]); });",
"s.hyp.logements_types = prevLireTypologies();\n  s.hyp.vefa_actif = !!(document.getElementById('prev-vefa-actif')||{}).checked; s.hyp.vefa_echeancier = prevLireVefaEcheancier();\n  s.fin = {}; Object.keys(PREV_CHAMPS_FIN).forEach(function(k){ s.fin[k] = _gn(PREV_CHAMPS_FIN[k]); });\n  s.fin.apport_historique = _gn('prev-apport-historique'); s.fin.echeancier_actif = !!(document.getElementById('prev-fin-echeancier-actif')||{}).checked; s.fin.echeancier = prevLireEcheancierDette();","read form");
rep("_prevSetMasseAuto(s.hyp.masse_salariale_auto);\n  prevAfficherTypologies(s.hyp.logements_types);",
"_prevSetMasseAuto(s.hyp.masse_salariale_auto);\n  prevAfficherTypologies(s.hyp.logements_types); prevAfficherEcheanciers(s);","fill form");
rep("var financement = P + n0(f.apports) + n0(f.subventions);",
"var financement = (f.echeancier_actif ? 0 : P) + n0(f.apports) + n0(f.subventions);","finance aggregate");
rep("var lotsM = z(), logementsM = z(), logementsPhysiquesM = z(), saleLogM = z(), saleM = z(), cosM = z(), imprM = z(), prodCashM = z(), encM = z(), intM = z(), capM = z();",
"var lotsM = z(), logementsM = z(), logementsPhysiquesM = z(), saleLogM = z(), saleM = z(), cosM = z(), imprM = z(), prodCashM = z(), encM = z(), intM = z(), capM = z(), financementM = z(), detteEncoursM = z();","monthly arrays");
rep("encM[lm] += apport * caLog;", "if (!h.vefa_actif) encM[lm] += apport * caLog;", "VEFA deposit double-count");
rep("if (m + 1 <= dur && outstanding > 0.5) {",
"if (!f.echeancier_actif && m + 1 <= dur && outstanding > 0.5) {","legacy debt loop");
rep("    });\n  }\n  var debut = new Date(s.date_debut || today());",
"    });\n  }\n  /* Crédit promoteur à tirages et remboursements datés : intérêts sur encours réellement tiré. */\n  var erreursEcheancier = _prevControleEcheanciers(s), encoursDette = 0;\n  if (f.echeancier_actif) {\n    (f.echeancier||[]).slice().sort(function(a,b){return a.mois-b.mois;}).forEach(function(op){ var ix=Math.max(0,Math.min(N-1,Math.floor(op.mois)-1)); if(op.type==='tirage')financementM[ix]+=Math.max(0,n0(op.montant)); });\n    for(var dm=0;dm<N;dm++){ encoursDette += financementM[dm]; intM[dm] += encoursDette*i; var rems=(f.echeancier||[]).filter(function(op){return op.type==='remboursement'&&Math.floor(op.mois)===dm+1;}).reduce(function(a,op){return a+Math.max(0,n0(op.montant));},0); var rembourse=Math.min(encoursDette,rems); capM[dm]+=rembourse; encoursDette-=rembourse; detteEncoursM[dm]=encoursDette; }\n  }\n  var debut = new Date(s.date_debut || today());","debt schedule loop");
rep("for (var jLog = 1; jLog <= credit; jLog++) {\n        var partLog = (1 - apport) * caLog / credit;\n        if (lm + jLog < N) encM[lm + jLog] += partLog;\n        else { creancesFin += partLog; creancesFinVA += partLog * vaFin(lm + jLog - N + 1); }\n      }",
"if (h.vefa_actif) {\n        (h.vefa_echeancier||[]).forEach(function(jalon){var pct=Math.max(0,n0(jalon.pct))/100, ix=lm+Math.max(0,Math.floor(n0(jalon.mois))); var enc=caLog*pct; if(ix<N)encM[ix]+=enc; else {creancesFin+=enc;creancesFinVA+=enc*vaFin(ix-N+1);}});\n      } else { for (var jLog = 1; jLog <= credit; jLog++) { var partLog = (1 - apport) * caLog / credit; if (lm + jLog < N) encM[lm + jLog] += partLog; else { creancesFin += partLog; creancesFinVA += partLog * vaFin(lm + jLog - N + 1); } } }","VEFA collection");
rep("var tvaColl = encM[t] * tva, fin0 = t === 0 ? financement : 0, inv0 = t === 0 ? invest : 0;",
"var tvaColl = encM[t] * tva, fin0 = (t === 0 ? financement : 0) + financementM[t], inv0 = t === 0 ? invest : 0;","monthly funding");
rep("var p = { an: a.an, caf: a.caf, emprunt: k === 0 ? P : 0, apports: k === 0 ? n0(f.apports) : 0, subventions: k === 0 ? n0(f.subventions) : 0,",
"var tiragesAn = f.echeancier_actif ? _cexpSomme12(financementM.slice(k*12,(k+1)*12)) : (k===0?P:0);\n    var p = { an: a.an, caf: a.caf, emprunt: tiragesAn, apports: k === 0 ? n0(f.apports) : 0, apportsHistorique: k === 0 ? n0(f.apport_historique) : 0, subventions: k === 0 ? n0(f.subventions) : 0,","annual finance plan");
rep("p.ressources = p.caf + p.emprunt + p.apports + p.subventions + Math.max(0, p.dDette)",
"p.ressources = p.caf + p.emprunt + p.apports + p.subventions + Math.max(0, p.dDette)","historical equity");
rep("return { H: H, N: N, years: years, treso: treso, plan: plan, totals: T, ecoCF: ecoCF, creancesFin: creancesFin,",
"return { H: H, N: N, years: years, treso: treso, plan: plan, totals: T, ecoCF: ecoCF, creancesFin: creancesFin, erreursEcheancier: erreursEcheancier, detteEncoursFin: encoursDette,","return metadata");
rep("['Capacité d\\'autofinancement', 'caf'], ['Emprunt bancaire', 'emprunt'], ['Apports des associés', 'apports'], ['Subventions', 'subventions'],",
"['Capacité d\\'autofinancement', 'caf'], ['Emprunt bancaire (tirages)', 'emprunt'], ['Apports nouveaux', 'apports'], ['Apport promoteur déjà réalisé (hors trésorerie)', 'apportsHistorique'], ['Subventions', 'subventions'],","plan display");
rep("if (c.plafondAtteint) alertes.push(",
"c.erreursEcheancier.forEach(function(x){alertes.push(x);});\n  if (s.fin.echeancier_actif && c.detteEncoursFin > 1) alertes.push('Encours bancaire restant en fin d’horizon : '+fmtF(c.detteEncoursFin)+' F.');\n  if (s.hyp.vefa_actif) alertes.push('Échéancier VEFA actif : les mois des jalons sont des hypothèses à confirmer avec le planning chantier et les contrats signés.');\n  if (c.plafondAtteint) alertes.push(","verdict warnings");
rep("lib: bancable ? '✔ Projet bancable' : (nbOk >= 3 ? '⚠ À consolider' : '✖ Risqué')",
"lib: bancable ? '✔ Indicateurs financiers favorables' : (nbOk >= 3 ? '⚠ À consolider' : '✖ Risque élevé')","verdict wording");
rep(`'<div style="font-size:12px;color:var(--blanc-dim);">' + v.nbOk + '/' + v.criteres.length + ' critères bancaires satisfaits · horizon '`,
`'<div style="font-size:12px;color:var(--blanc-dim);">Pré-analyse interne (ne vaut pas décision de crédit) · ' + v.nbOk + '/' + v.criteres.length + ' indicateurs · horizon '`,"verdict disclaimer");
rep("+ L('Emprunt / taux / durée (dont différé)', _prevFcfa(f.emp_montant) + ' / ' + f.emp_taux + ' % / ' + f.emp_duree + ' mois (' + f.emp_differe + ')')",
"+ L('Emprunt / taux / durée (dont différé)', _prevFcfa(f.emp_montant) + ' / ' + f.emp_taux + ' % / ' + f.emp_duree + ' mois (' + f.emp_differe + ')')\n    + L('Apport promoteur déjà réalisé (hors trésorerie)', _prevFcfa(f.apport_historique))\n    + L('Échéancier VEFA contractuel', h.vefa_actif ? (h.vefa_echeancier.reduce(function(a,x){return a+(+x.pct||0);},0)).toFixed(1)+' % ventilés par jalons' : 'Solde lissé (mode simplifié)')\n    + L('Financement bancaire', f.echeancier_actif ? 'Tirages / remboursements datés' : 'Amortissement standard')",
"synthesis rows");
rep("var contenu = '<h3>Synthèse du projet — ' + v.lib + ' (' + v.nbOk + '/' + v.criteres.length + ' critères)</h3>' + _prevSyntheseHTML(s, c)",
"var contenu = '<h3>Synthèse du projet — ' + v.lib + ' (' + v.nbOk + '/' + v.criteres.length + ' indicateurs)</h3><p><b>Réserve :</b> cette simulation est un support d’analyse interne. Elle ne constitue ni un avis de crédit ni une validation des garanties, titres fonciers, autorisations, devis ou contrats.</p>' + _prevSyntheseHTML(s, c)",
"PDF disclaimer");

rep("vefa_echeancier: [{libelle:'Réservation / fondations',pct:25,mois:0},{libelle:'Murs & toiture',pct:30,mois:3},{libelle:'Finitions',pct:30,mois:6},{libelle:'Livraison / clés',pct:15,mois:12}],",
"vefa_echeancier: [{libelle:'Réservation / fondations',pct:25,mois:0},{libelle:'Murs & toiture',pct:30,mois:3},{libelle:'Finitions',pct:30,mois:6},{libelle:'Livraison / clés',pct:15,mois:12}],\n      frais_souscription: [{type:'Villa basse 4 pièces',tarif:500000,dossiers:0,mois:1},{type:'Villa duplex 4 pièces',tarif:500000,dossiers:0,mois:1},{type:'Villa duplex 6 pièces',tarif:750000,dossiers:0,mois:1},{type:'Villa duplex 7 pièces standard',tarif:750000,dossiers:0,mois:1},{type:'Villa duplex 7 pièces avec piscine',tarif:750000,dossiers:0,mois:1},{type:'Immeuble R+2',tarif:1000000,dossiers:0,mois:1}],",
"subscription defaults");
rep("o.hyp.vefa_echeancier = (Array.isArray(o.hyp.vefa_echeancier) && o.hyp.vefa_echeancier.length ? o.hyp.vefa_echeancier : d.hyp.vefa_echeancier).map(function(t){ return Object.assign({}, t); });",
"o.hyp.vefa_echeancier = (Array.isArray(o.hyp.vefa_echeancier) && o.hyp.vefa_echeancier.length ? o.hyp.vefa_echeancier : d.hyp.vefa_echeancier).map(function(t){ return Object.assign({}, t); });\n  o.hyp.frais_souscription = (Array.isArray(o.hyp.frais_souscription) && o.hyp.frais_souscription.length ? o.hyp.frais_souscription : d.hyp.frais_souscription).map(function(t){ return Object.assign({}, t); });",
"subscription normalization");
const feeUI = `
          <div class="form-section-title" style="font-size:13px;color:var(--blanc-dim);">Frais de souscription — encaissement à l’ouverture du dossier</div>
          <div style="font-size:11px;color:var(--blanc-dim);margin:4px 0 8px;">Recette distincte du prix de vente, non remboursable selon les conditions communiquées. Saisir le nombre de dossiers (et non le nombre automatique de logements) et le mois d’ouverture. Les tarifs sont modifiables.</div>
          <div id="prev-frais-souscription"></div>`;
rep("          <div style=\"margin:6px 0 14px;\"><button type=\"button\" class=\"btn btn-secondary btn-sm\" onclick=\"prevAjouterMouvementDette()\">＋ Ajouter un tirage / remboursement</button></div>`;",
"          <div style=\"margin:6px 0 14px;\"><button type=\"button\" class=\"btn btn-secondary btn-sm\" onclick=\"prevAjouterMouvementDette()\">＋ Ajouter un tirage / remboursement</button></div>\n" + feeUI + "`;",
"subscription UI");
const feeHelpers = `
function prevLireFraisSouscription(){
 var b=document.getElementById('prev-frais-souscription');if(!b)return [];
 return Array.from(b.querySelectorAll('tr[data-prev-frais]')).map(function(tr){
  var v=function(k){var e=tr.querySelector('[data-frais="'+k+'"]');return e?e.value:'';};
  return {type:v('type'),tarif:Math.max(0,+v('tarif')||0),dossiers:Math.max(0,Math.floor(+v('dossiers')||0)),mois:Math.floor(+v('mois')||1)};
 });
}
function prevAfficherFraisSouscription(rows){
 var b=document.getElementById('prev-frais-souscription');if(!b)return;
 rows=Array.isArray(rows)?rows:[];
 b.innerHTML='<div class="table-wrap"><table style="width:100%;font-size:12px;"><thead><tr><th>Typologie</th><th>Tarif / dossier (F)</th><th>Dossiers ouverts</th><th>Mois d’ouverture</th></tr></thead><tbody>'
 +rows.map(function(x){return '<tr data-prev-frais><td>'+escHtml(x.type||'')+'</td><td><input class="form-control" type="number" min="0" data-frais="tarif" value="'+(Number(x.tarif)||0)+'"></td><td><input class="form-control" type="number" min="0" step="1" data-frais="dossiers" value="'+(Number(x.dossiers)||0)+'"></td><td><input class="form-control" type="number" min="1" step="1" max="60" data-frais="mois" value="'+(Number(x.mois)||1)+'"></td></tr>';}).join('')+'</tbody></table></div>';
 b.querySelectorAll('input').forEach(function(e){e.addEventListener('input',prevRender);e.addEventListener('change',prevRender);});
}
`;
rep("function prevLireTypologies() {",feeHelpers+"function prevLireTypologies() {","subscription helpers");
rep("s.hyp.logements_types = prevLireTypologies();\n  s.hyp.vefa_actif",
"s.hyp.logements_types = prevLireTypologies(); s.hyp.frais_souscription = prevLireFraisSouscription();\n  s.hyp.vefa_actif",
"subscription read form");
rep("prevAfficherTypologies(s.hyp.logements_types); prevAfficherEcheanciers(s);",
"prevAfficherTypologies(s.hyp.logements_types); prevAfficherEcheanciers(s); prevAfficherFraisSouscription(s.hyp.frais_souscription);",
"subscription fill form");
rep("var lotsM = z(), logementsM = z(), logementsPhysiquesM = z(), saleLogM = z(), saleM = z(), cosM = z(), imprM = z(), prodCashM = z(), encM = z(), intM = z(), capM = z(), financementM = z(), detteEncoursM = z();",
"var lotsM = z(), logementsM = z(), logementsPhysiquesM = z(), saleLogM = z(), saleM = z(), cosM = z(), imprM = z(), prodCashM = z(), encM = z(), fraisSouscriptionM = z(), intM = z(), capM = z(), financementM = z(), detteEncoursM = z();",
"subscription monthly array");
rep("/* Les ventes se poursuivent après l'horizon : leur foncier et leurs travaux engagés avant la fin restent",
"/* Frais de souscription : encaissement unique, au mois d'ouverture de chaque dossier ; aucun lien automatique au nombre de logements. */\n  (h.frais_souscription||[]).forEach(function(fs){var q=Math.max(0,Math.floor(n0(fs.dossiers))),mois=Math.floor(n0(fs.mois));if(q&&fs.tarif>0&&mois>=1&&mois<=N)fraisSouscriptionM[mois-1]+=q*n0(fs.tarif);});\n  /* Les ventes se poursuivent après l'horizon : leur foncier et leurs travaux engagés avant la fin restent",
"subscription cash timing");
rep("interets: 0, rembCapital: 0, encaisse: 0, prodCash: 0, dotations: dotationAn(y), hao: 0 };",
"interets: 0, rembCapital: 0, encaisse: 0, prodCash: 0, produitsSouscription: 0, dotations: dotationAn(y), hao: 0 };",
"subscription annual field");
rep("a.interets += intM[mm]; a.rembCapital += capM[mm]; a.encaisse += encM[mm]; a.prodCash += prodCashM[mm];",
"a.interets += intM[mm]; a.rembCapital += capM[mm]; a.encaisse += encM[mm]; a.prodCash += prodCashM[mm]; a.produitsSouscription += fraisSouscriptionM[mm];",
"subscription annual aggregation");
rep("a.va = a.CA - a.consommations;",
"a.va = a.CA + a.produitsSouscription - a.consommations;",
"subscription added to value added");
rep("var tvaColl = encM[t] * tva, fin0 =",
"var tvaColl = encM[t] * tva, fin0 =",
"subscription VAT excluded");
rep("var inflow = encM[t] + tvaColl + fin0, outflow =",
"var inflow = encM[t] + fraisSouscriptionM[t] + tvaColl + fin0, outflow =",
"subscription treasury inflow");
rep("enc: encM[t], tva: tvaColl, financement: fin0,",
"enc: encM[t], fraisSouscription: fraisSouscriptionM[t], tva: tvaColl, financement: fin0,",
"subscription treasury row");
rep("var T = { CA: 0, CA_logements: 0, CA_lots: 0, rNet: 0,",
"var T = { CA: 0, CA_logements: 0, CA_lots: 0, fraisSouscription: 0, rNet: 0,",
"subscription totals field");
rep("years.forEach(function(a){ T.CA += a.CA; T.CA_logements += a.CA_logements;",
"years.forEach(function(a){ T.CA += a.CA; T.fraisSouscription += a.produitsSouscription; T.CA_logements += a.CA_logements;",
"subscription totals aggregation");
rep("for (var mc = ya * 12; mc < (ya + 1) * 12; mc++) { var x = treso[mc]; v += x.enc - x.production - x.exploitation - x.is - x.invest; }",
"for (var mc = ya * 12; mc < (ya + 1) * 12; mc++) { var x = treso[mc]; v += x.enc + x.fraisSouscription - x.production - x.exploitation - x.is - x.invest; }",
"subscription economic cashflow");
rep("mensuel: { sale: saleM, cos: cosM.map(function(x, k){ return x + imprM[k]; }) },",
"mensuel: { sale: saleM, cos: cosM.map(function(x, k){ return x + imprM[k]; }), fraisSouscription: fraisSouscriptionM },",
"subscription monthly return");
rep("var cols = [['enc', 'Encaissements ventes'], ['tva', 'TVA collectée = reversée'],",
"var cols = [['enc', 'Encaissements ventes'], ['fraisSouscription', 'Frais de souscription'], ['tva', 'TVA collectée = reversée'],",
"subscription treasury display");
rep("['Chiffre d'affaires (ventes HT)', 'CA'],",
"['Chiffre d'affaires (ventes HT)', 'CA'], ['Frais de souscription (hors CA ventes)', 'produitsSouscription'],",
"subscription P&L line");
rep(" + L('Chiffre d\\'affaires cumulé (' + c.H + ' ans, ' + c.totals.lots.toFixed(0) + ' lots)', _prevFcfa(c.totals.CA))",
" + L('Chiffre d\\'affaires cumulé (' + c.H + ' ans, ' + c.totals.lots.toFixed(0) + ' lots)', _prevFcfa(c.totals.CA))\n    + L('Frais de souscription encaissés (hors ventes)', _prevFcfa(c.totals.fraisSouscription))",
"subscription synthesis");

fs.writeFileSync(p,s);
console.log('Prévisionnel bancaire amélioré : échéancier VEFA, tirages/remboursements datés, apport historique séparé, avertissements de cohérence et réserve de non-avis bancaire.');

// Trigger CI after workflow installation.
