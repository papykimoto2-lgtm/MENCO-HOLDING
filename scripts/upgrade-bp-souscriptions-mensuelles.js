const fs=require('fs');
const file='menko-immo.html';let s=fs.readFileSync(file,'utf8');
function replaceOnce(oldText,newText,label){if(s.includes(newText))return;const i=s.indexOf(oldText);if(i<0)throw new Error('Bloc introuvable: '+label);if(s.indexOf(oldText,i+oldText.length)>=0)throw new Error('Bloc non unique: '+label);s=s.slice(0,i)+newText+s.slice(i+oldText.length);}
const oldCompute="  /* Frais de souscription : encaissement unique, au mois d'ouverture de chaque dossier ; aucun lien automatique au nombre de logements. */\n  (h.frais_souscription||[]).forEach(function(fs){var q=Math.max(0,Math.floor(n0(fs.dossiers))),mois=Math.floor(n0(fs.mois));if(q&&fs.tarif>0&&mois>=1&&mois<=N)fraisSouscriptionM[mois-1]+=q*n0(fs.tarif);});";
const newCompute="  /* Frais de souscription : ventilation mensuelle par typologie ; compatibilité anciens scénarios. */\n  (h.frais_souscription||[]).forEach(function(fs){var tarif=Math.max(0,n0(fs.tarif)),rep=Array.isArray(fs.repartition)?fs.repartition:null;if(tarif<=0)return;if(rep){for(var fi=0;fi<Math.min(rep.length,N);fi++){var fq=Math.max(0,Math.floor(n0(rep[fi])));if(fq)fraisSouscriptionM[fi]+=fq*tarif;}}else{var q=Math.max(0,Math.floor(n0(fs.dossiers))),mois=Math.floor(n0(fs.mois));if(q&&mois>=1&&mois<=N)fraisSouscriptionM[mois-1]+=q*tarif;}});";
replaceOnce(oldCompute,newCompute,'calcul mensuel');
const start='function prevFraisLibelleMois(i){',end='function prevLireTypologies()';
const a=s.indexOf(start),b=s.indexOf(end,a);
if(a<0||b<0||b<=a)throw new Error('Bloc UI mensuel introuvable');
const ui=String.raw\`function prevFraisLibelleMois(i){
 var d=String((document.getElementById('prev-date')||{}).value||((APP._prevCurrent||{}).date_debut)||'2027-01-01');
 var p=d.slice(0,7).split('-'),dt=new Date((+p[0]||2027),(+p[1]||1)-1+i,1);
 return ['Jan','Fév','Mar','Avr','Mai','Juin','Juil','Août','Sep','Oct','Nov','Déc'][dt.getMonth()]+' '+String(dt.getFullYear()).slice(-2);
}
function prevLireFraisSouscription(){
 var b=document.getElementById('prev-frais-souscription');if(!b)return [];
 return Array.from(b.querySelectorAll('tr[data-prev-frais]')).map(function(tr){
  var v=function(k){var e=tr.querySelector('[data-frais="'+k+'"]');return e?e.value:'';};
  var rep=[];for(var i=0;i<36;i++)rep.push(Math.max(0,Math.floor(+v('m'+i)||0)));
  var total=rep.reduce(function(a,n){return a+n;},0),premier=rep.findIndex(function(n){return n>0;});
  return {type:v('type'),tarif:Math.max(0,+v('tarif')||0),dossiers:total,mois:premier<0?1:premier+1,repartition:rep};
 });
}
function prevFraisActualiserTotaux(){
 var b=document.getElementById('prev-frais-souscription');if(!b)return;
 var tot=Array(36).fill(0),nb=0,ca=0;
 b.querySelectorAll('tr[data-prev-frais]').forEach(function(tr){
  var tarif=Math.max(0,+((tr.querySelector('[data-frais="tarif"]')||{}).value)||0),q=0;
  for(var i=0;i<36;i++){var n=Math.max(0,Math.floor(+((tr.querySelector('[data-frais="m'+i+'"]')||{}).value)||0));tot[i]+=n;q+=n;}
  nb+=q;ca+=q*tarif;var el=tr.querySelector('[data-frais-total]');if(el)el.textContent=q.toLocaleString('fr-FR');
 });
 for(var j=0;j<36;j++){var t=b.querySelector('[data-frais-col="'+j+'"]');if(t)t.textContent=tot[j].toLocaleString('fr-FR');}
 var nEl=b.querySelector('[data-frais-total-dossiers]'),cEl=b.querySelector('[data-frais-total-ca]');
 if(nEl)nEl.textContent=nb.toLocaleString('fr-FR');if(cEl)cEl.textContent=ca.toLocaleString('fr-FR')+' F';
}
function prevAfficherFraisSouscription(rows){
 var b=document.getElementById('prev-frais-souscription');if(!b)return;
 rows=Array.isArray(rows)?rows:[];
 var labels=Array.from({length:36},function(_,i){return prevFraisLibelleMois(i);});
 b.innerHTML='<div class="table-wrap" style="overflow-x:auto;"><table style="min-width:2700px;width:100%;font-size:11px;"><thead><tr><th style="position:sticky;left:0;background:var(--card);z-index:2;">Typologie</th><th>Tarif / dossier (F)</th>'
 +labels.map(function(l){return '<th style="min-width:62px;text-align:center;">'+l+'</th>';}).join('')
 +'<th>Total dossiers</th></tr></thead><tbody>'
 +rows.map(function(x){var rep=Array.isArray(x.repartition)?x.repartition.slice(0,36):Array(36).fill(0);while(rep.length<36)rep.push(0);if(!Array.isArray(x.repartition)&&(+x.dossiers||0)>0){var m=Math.max(1,Math.min(36,Math.floor(+x.mois||1)))-1;rep[m]=Math.max(0,Math.floor(+x.dossiers||0));}return '<tr data-prev-frais><td style="position:sticky;left:0;background:var(--card);z-index:1;white-space:nowrap;">'+escHtml(x.type||'')+'</td><td><input class="form-control" style="width:112px;" type="number" min="0" data-frais="tarif" value="'+(Number(x.tarif)||0)+'"></td>'
 +rep.map(function(n,i){return '<td><input class="form-control" style="width:58px;padding:5px 3px;text-align:center;" type="number" min="0" step="1" data-frais="m'+i+'" value="'+(Number(n)||0)+'"></td>';}).join('')
 +'<td data-frais-total>0</td></tr>';}).join('')
 +'</tbody><tfoot><tr><th colspan="2">Total dossiers / mois</th>'+labels.map(function(_,i){return '<th data-frais-col="'+i+'">0</th>';}).join('')+'<th data-frais-total-dossiers>0</th></tr></tfoot></table></div><div style="margin-top:8px;font-weight:600;">Total frais de souscription prévisionnels : <span data-frais-total-ca>0 F</span></div>';
 b.querySelectorAll('input').forEach(function(e){e.addEventListener('input',function(){prevFraisActualiserTotaux();prevRender();});e.addEventListener('change',function(){prevFraisActualiserTotaux();prevRender();});});
 prevFraisActualiserTotaux();
}
\`;
s=s.slice(0,a)+ui+s.slice(b);
fs.writeFileSync(file,s,'utf8');
console.log('OK : frais de souscription ventilables mois par mois sur 36 mois (2027-2029).');
