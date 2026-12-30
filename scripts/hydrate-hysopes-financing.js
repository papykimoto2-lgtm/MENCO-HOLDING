const fs = require('fs');
const path = 'menko-immo.html';
let source = fs.readFileSync(path, 'utf8');

const helper = `
function _prevHydraterHysopesDette(s) {
  if (!s || s.id !== 'hysope-bp-20261230-v2') return false;
  s.fin = s.fin || {};
  var changed = false;
  if (!Array.isArray(s.fin.echeancier) || !s.fin.echeancier.length) {
    s.fin.echeancier = [
      { type: 'tirage', mois: 1, montant: 350000000 },
      { type: 'tirage', mois: 4, montant: 150000000 },
      { type: 'remboursement', mois: 9, montant: 250000000 },
      { type: 'remboursement', mois: 12, montant: 250000000 }
    ];
    s.fin.echeancier_actif = true;
    changed = true;
  }
  if (+s.fin.emp_montant !== 500000000) { s.fin.emp_montant = 500000000; changed = true; }
  if (+s.fin.emp_duree !== 12) { s.fin.emp_duree = 12; changed = true; }
  // Le dossier provisionne déjà 265 M FCFA de frais financiers : ne pas ajouter d'intérêts une seconde fois.
  if (+s.fin.emp_taux !== 0) { s.fin.emp_taux = 0; changed = true; }
  if (s.fin.emp_differe == null) { s.fin.emp_differe = 0; changed = true; }
  // Les 300 M FCFA sont déjà investis dans le foncier et les ACD : les afficher
  // comme apport historique, sans les réinjecter comme ressource de trésorerie nouvelle.
  if (+s.fin.apport_historique !== 300000000) { s.fin.apport_historique = 300000000; changed = true; }
  if (+s.fin.apports === 300000000) { s.fin.apports = 0; changed = true; }
  s._hysopes_financement_source = 'Dossier_Complet_Les_Residences_Hysope_25-12-2026';
  return changed;
}
`;

if (!source.includes('function _prevHydraterHysopesDette(s)')) {
  const fnAnchor = 'function loadPrevisionnel() {';
  if (!source.includes(fnAnchor)) throw new Error('Ancre loadPrevisionnel introuvable');
  source = source.replace(fnAnchor, helper + '\n' + fnAnchor);
}

const loadAnchor = 'function loadPrevisionnel() {\n  if (!DATA.previsionnels) DATA.previsionnels = [];';
const loadPatch = loadAnchor + `
  var _hysopesScenario = DATA.previsionnels.find(function(x) { return x.id === 'hysope-bp-20261230-v2'; });
  if (_hysopesScenario && _prevHydraterHysopesDette(_hysopesScenario)) {
    if (APP._prevCurrent && APP._prevCurrent.id === _hysopesScenario.id) APP._prevCurrent = _hysopesScenario;
    var _hysopesSnapshot = JSON.parse(JSON.stringify(_hysopesScenario));
    if (typeof dbPut === 'function') dbPut('previsionnels', _hysopesSnapshot);
    if (typeof syncToSupabase === 'function') syncToSupabase('pi_previsionnels', _hysopesSnapshot);
  }`;
if (!source.includes('var _hysopesScenario = DATA.previsionnels.find')) {
  if (!source.includes(loadAnchor)) throw new Error('Ancre de chargement du scénario introuvable');
  source = source.replace(loadAnchor, loadPatch);
}

fs.writeFileSync(path, source);
console.log('HYSOPES : échéancier bancaire M1/M4/M9/M12 restauré, apport historique séparé et sauvegarde locale/cloud activée.');
